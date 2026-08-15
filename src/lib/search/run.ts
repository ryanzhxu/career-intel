/**
 * Search run orchestration — the heart of the system.
 * Wires together connectors, normalization, gates, scoring, and coverage.
 *
 * Pipeline:
 * 1. Create SearchRun row (status 'running')
 * 2. Check quota; cap results if needed
 * 3. Query enabled sources, handle failures gracefully
 * 4. For each raw result: normalize → upsert → parse compensation
 * 5. Create OpportunityAssessment for every listing
 * 6. Fetch user's declarations + evidence
 * 7. Run gates (before scoring)
 * 8. Persist gate evaluations
 * 9. Run scoring on every listing (including failed ones)
 * 10. Persist factor scores
 * 11. Implement saturation rule (stop on 80%+ duplicates)
 * 12. Mark disappeared listings
 * 13. Write coverage log
 * 14. Increment usage
 * 15. Mark run complete or failed
 */

import type { PrismaClient } from '@prisma/client';
import { db as defaultDb } from '@/lib/db';
import { getConnector } from '@/lib/connectors/registry';
import type { SourceConnector, FetchMeta, ConnectorQuery } from '@/lib/connectors/types';
import { normalizeRawListing, upsertListing, markDisappeared } from '@/lib/normalize/listing';
import { parseCompensation } from '@/lib/normalize/compensation';
import { evaluateAll, persistEvaluations } from '@/lib/gates';
import { scoreAll, persistScores } from '@/lib/scoring';
import { writeCoverageLog } from '@/lib/coverage';
import { checkQuota, incrementUsage } from '@/lib/usage';

export interface SearchRunResult {
  searchRunId: string;
  status: string;
  listingsRetrieved: number;
  listingsNew: number;
  saturationReached: boolean;
}

export interface SearchRunParams {
  keywords: string[];
  location?: string;
  countryCode?: string;
  mode: string;
  savedSearchId?: string;
}

/**
 * Execute a search run: query sources, normalize, gate, score, and persist everything.
 * This function wraps the pipeline to ensure even partial failures update the SearchRun status.
 */
export async function runSearch(
  tenantId: string,
  userId: string,
  params: SearchRunParams,
  database: PrismaClient = defaultDb
): Promise<SearchRunResult> {
  // Get or create a SavedSearch if savedSearchId provided
  let savedSearchId = params.savedSearchId;

  if (!savedSearchId) {
    // Ephemeral run without a saved search — create a temporary one
    // (In production this might not be persisted, but schema requires savedSearchId FK)
    const tempSavedSearch = await database.savedSearch.create({
      data: {
        tenantId,
        userId,
        name: `[Ephemeral] ${params.keywords.join(', ')}`,
        mode: params.mode,
        criteria: {
          keywords: params.keywords,
          location: params.location,
          countryCode: params.countryCode,
        },
        refreshCadence: 'weekly', // Default; not user-controlled for ephemeral searches
        active: false, // Don't pollute saved searches list
      },
    });
    savedSearchId = tempSavedSearch.id;
  }

  // Create the SearchRun row
  const searchRun = await database.searchRun.create({
    data: {
      tenantId,
      savedSearchId,
      startedAt: new Date(),
      status: 'running',
    },
  });

  try {
    const result = await runSearchPipeline(
      tenantId,
      userId,
      searchRun.id,
      params,
      database
    );

    // Update to completed state
    await database.searchRun.update({
      where: { id: searchRun.id },
      data: {
        status: 'completed',
        finishedAt: new Date(),
        listingsRetrieved: result.listingsRetrieved,
        listingsNew: result.listingsNew,
        saturationReached: result.saturationReached,
      },
    });

    return {
      searchRunId: searchRun.id,
      status: 'completed',
      listingsRetrieved: result.listingsRetrieved,
      listingsNew: result.listingsNew,
      saturationReached: result.saturationReached,
    };
  } catch (error) {
    // Mark as failed rather than leaving it stuck at 'running'
    await database.searchRun.update({
      where: { id: searchRun.id },
      data: {
        status: 'failed',
        finishedAt: new Date(),
      },
    }).catch(() => {
      // If update itself fails, log but don't throw again
      console.error('Failed to mark search run as failed', error);
    });

    throw error;
  }
}

/**
 * Internal pipeline implementation.
 * Separated for testing and error handling.
 */
async function runSearchPipeline(
  tenantId: string,
  userId: string,
  searchRunId: string,
  params: SearchRunParams,
  database: PrismaClient
): Promise<{ listingsRetrieved: number; listingsNew: number; saturationReached: boolean }> {
  let listingsRetrieved = 0;
  let listingsNew = 0;
  let saturationReached = false;
  const seenDedupeKeys = new Set<string>();
  const seenListingIds = new Set<string>();
  const allCoverageResults: Array<{
    sourceKey: string;
    sourceDisplayName: string;
    authBasis: 'public-api' | 'api-key' | 'partner-agreement';
    meta: FetchMeta | null;
  }> = [];

  // Get user's declarations and evidence for gating
  const declarations = await database.eligibilityDeclaration.findMany({
    where: { tenantId, userId },
  });

  const evidence = await database.evidenceItem.findMany({
    where: { tenantId, userId },
  });

  // Check quota before issuing any queries
  const quotaCheck = await checkQuota(tenantId, 'results_per_refresh');
  let resultsLimit = quotaCheck.allowed ? quotaCheck.limit : quotaCheck.used;
  if (resultsLimit === Infinity) {
    resultsLimit = 1000; // Reasonable default for unlimited plans
  }

  // Get enabled sources from the database
  const sources = await database.source.findMany({
    where: { enabled: true },
  });

  if (sources.length === 0) {
    throw new Error('No enabled sources configured');
  }

  // Query each source
  for (const source of sources) {
    try {
      const connector = getConnector(source.key);
      const query: ConnectorQuery = {
        keywords: params.keywords,
        location: params.location,
        countryCode: params.countryCode,
        limit: Math.ceil(resultsLimit / sources.length), // Distribute limit across sources
      };

      const { raw, meta } = await connector.search(query);
      allCoverageResults.push({
        sourceKey: source.key,
        sourceDisplayName: source.displayName,
        authBasis: source.authBasis as 'public-api' | 'api-key' | 'partner-agreement',
        meta,
      });

      // Process each raw result
      let duplicatesInThisBatch = 0;
      let newInThisBatch = 0;

      for (const rawItem of raw) {
        if (listingsRetrieved >= resultsLimit) {
          // Hit the limit
          saturationReached = true;
          break;
        }

        try {
          const { externalId, payload } = connector.toRawListing(rawItem);
          const normalized = normalizeRawListing(payload, source.key);

          if (seenDedupeKeys.has(normalized.dedupeKey)) {
            // Already seen; don't count as new
            duplicatesInThisBatch++;
            continue;
          }

          seenDedupeKeys.add(normalized.dedupeKey);
          newInThisBatch++;

          // Upsert the listing
          const url = source.baseUrl
            ? `${source.baseUrl}/${externalId}`
            : `${source.displayName}:${externalId}`;
          const jobListingId = await upsertListing(
            normalized,
            source.key,
            externalId,
            url,
            database
          );

          seenListingIds.add(jobListingId);
          listingsRetrieved++;

          // Parse compensation if available
          if (normalized.descriptionText) {
            const compResult = parseCompensation(normalized.descriptionText);
            if (compResult.basis !== 'not-disclosed' || compResult.minAmount !== null) {
              await database.compensationRecord.create({
                data: {
                  jobListingId,
                  minAmount: compResult.minAmount,
                  maxAmount: compResult.maxAmount,
                  currency: compResult.currency,
                  period: compResult.period,
                  basis: compResult.basis,
                  grossOrNet: compResult.grossOrNet,
                  includesBonus: compResult.includesBonus,
                  sourceUrl: compResult.sourceUrl,
                  observedAt: new Date(),
                },
              });
            }
          }

          // Create OpportunityAssessment for this listing
          // CRITICAL: Must create for every listing, even before gates,
          // because markDisappeared uses these rows to determine "seen" status
          const assessment = await database.opportunityAssessment.create({
            data: {
              tenantId,
              userId,
              jobListingId,
              searchRunId,
              overallGateStatus: 'unknown', // Will update after gates run
            },
          });

          // Fetch compensation records for gating
          const compensationRecords = await database.compensationRecord.findMany({
            where: { jobListingId },
          });

          // Get the full JobListing for gating
          const listing = await database.jobListing.findUniqueOrThrow({
            where: { id: jobListingId },
          });

          // Run gates
          const { evaluations, overallGateStatus } = evaluateAll(
            { ...listing, compensationRecords },
            declarations,
            evidence
          );

          // Persist gate evaluations
          await persistEvaluations(database, assessment.id, evaluations);

          // Update assessment with overall gate status
          await database.opportunityAssessment.update({
            where: { id: assessment.id },
            data: { overallGateStatus },
          });

          // Run scoring (even for failed gates)
          const scores = scoreAll({
            listing: { ...listing, compensationRecords },
            declarations,
            evidence,
          });

          // Persist factor scores
          await persistScores(database, assessment.id, scores);

          // Count as new
          listingsNew++;
        } catch (itemError) {
          // Skip this item but continue processing others
          console.error(`Error processing item from ${source.key}:`, itemError);
          continue;
        }
      }

      // Check for saturation: if this batch was 80%+ duplicates, stop querying more sources
      const totalInBatch = duplicatesInThisBatch + newInThisBatch;
      if (totalInBatch > 0 && duplicatesInThisBatch > 0) {
        const duplicateRatio = duplicatesInThisBatch / totalInBatch;
        if (duplicateRatio > 0.8) {
          saturationReached = true;
          break;
        }
      }

      if (listingsRetrieved >= resultsLimit) {
        saturationReached = true;
        break;
      }
    } catch (sourceError) {
      // Record as blind spot and continue with next source
      allCoverageResults[allCoverageResults.length - 1] = {
        sourceKey: source.key,
        sourceDisplayName: source.displayName,
        authBasis: source.authBasis as 'public-api' | 'api-key' | 'partner-agreement',
        meta: null, // Indicate failure
      };
      console.error(`Error querying ${source.key}:`, sourceError);
      continue;
    }
  }

  // Saturation rule is checked after each source's batch above

  // Mark disappeared listings
  const previousRuns = await database.searchRun.findMany({
    where: {
      savedSearchId: (await database.searchRun.findUniqueOrThrow({
        where: { id: searchRunId },
      })).savedSearchId,
      createdAt: { lt: new Date(Date.now() - 60000) }, // Find older runs
    },
    orderBy: { startedAt: 'desc' },
    take: 2, // Previous 2 runs
  });

  if (previousRuns.length === 2) {
    const searchRunIds = [searchRunId, previousRuns[0].id, previousRuns[1].id];
    await markDisappeared(seenListingIds, searchRunIds, database);
  }

  // Write coverage log
  await writeCoverageLog(database, {
    tenantId,
    searchRunId,
    results: allCoverageResults,
  });

  // Increment usage only if we processed results
  if (listingsRetrieved > 0) {
    await incrementUsage(tenantId, 'results_per_refresh');
  }

  return {
    listingsRetrieved,
    listingsNew,
    saturationReached,
  };
}
