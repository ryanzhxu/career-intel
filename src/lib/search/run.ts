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
import type { QuotaCheck } from '@/lib/types';

export interface SearchRunResult {
  searchRunId: string;
  status: string;
  listingsRetrieved: number;
  listingsNew: number;
  saturationReached: boolean;
}

/**
 * Thrown when a tenant is already at or over their results_per_refresh quota.
 * Caught by runSearch() so the SearchRun is marked with a distinct
 * 'quota_exceeded' status instead of 'failed', and no source is ever queried.
 */
export class QuotaExceededError extends Error {
  constructor(public readonly quota: QuotaCheck) {
    super(
      `results_per_refresh quota exceeded: used ${quota.used} of ${quota.limit}`
    );
    this.name = 'QuotaExceededError';
  }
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
    if (error instanceof QuotaExceededError) {
      // A blocked tenant is not a pipeline failure: mark a distinct status,
      // record zero results, and never touch usage or sources.
      await database.searchRun.update({
        where: { id: searchRun.id },
        data: {
          status: 'quota_exceeded',
          finishedAt: new Date(),
          listingsRetrieved: 0,
          listingsNew: 0,
          saturationReached: false,
        },
      });

      return {
        searchRunId: searchRun.id,
        status: 'quota_exceeded',
        listingsRetrieved: 0,
        listingsNew: 0,
        saturationReached: false,
      };
    }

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
  type CoverageResult = {
    sourceKey: string;
    sourceDisplayName: string;
    authBasis: 'public-api' | 'api-key' | 'partner-agreement';
    meta: FetchMeta | null;
  };
  // Keyed by source.key rather than appended-to-and-patched-by-index, so a
  // source's own success/failure can never be attributed to a different
  // source (see run.ts history: an array-index patch here used to clobber
  // whichever source happened to be last, silently losing coverage data).
  const coverageBySource = new Map<string, CoverageResult>();

  // Check quota BEFORE doing any other work. A blocked tenant must not
  // trigger a single source query or touch a single listing.
  const quotaCheck = await checkQuota(tenantId, 'results_per_refresh');
  if (!quotaCheck.allowed) {
    throw new QuotaExceededError(quotaCheck);
  }
  let resultsLimit = quotaCheck.limit;
  if (resultsLimit === Infinity) {
    resultsLimit = 1000; // Reasonable default for unlimited plans
  }

  // Get user's declarations and evidence for gating
  const declarations = await database.eligibilityDeclaration.findMany({
    where: { tenantId, userId },
  });

  const evidence = await database.evidenceItem.findMany({
    where: { tenantId, userId },
  });

  // Get enabled sources from the database
  const sources = await database.source.findMany({
    where: { enabled: true },
  });

  if (sources.length === 0) {
    throw new Error('No enabled sources configured');
  }

  // Query each source
  for (const source of sources) {
    // Seed a failure-shaped placeholder for this source BEFORE calling
    // connector.search(). If search() throws, this placeholder is already
    // correctly attributed to this source's key — no index-based patching
    // that could touch a different source's entry.
    coverageBySource.set(source.key, {
      sourceKey: source.key,
      sourceDisplayName: source.displayName,
      authBasis: source.authBasis as 'public-api' | 'api-key' | 'partner-agreement',
      meta: null,
    });

    try {
      const connector = getConnector(source.key);
      const query: ConnectorQuery = {
        keywords: params.keywords,
        location: params.location,
        countryCode: params.countryCode,
        limit: Math.ceil(resultsLimit / sources.length), // Distribute limit across sources
      };

      const { raw, meta } = await connector.search(query);
      // Success: replace this source's own placeholder with real meta.
      coverageBySource.set(source.key, {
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
      // This source's placeholder (meta: null, seeded above under its own
      // key) already correctly records the failure — nothing to patch.
      console.error(`Error querying ${source.key}:`, sourceError);
      continue;
    }
  }

  const allCoverageResults: Array<{
    sourceKey: string;
    sourceDisplayName: string;
    authBasis: 'public-api' | 'api-key' | 'partner-agreement';
    meta: FetchMeta | null;
  }> = sources.map((source) => coverageBySource.get(source.key)!);

  // Saturation rule is checked after each source's batch above

  // Mark disappeared listings. Exclude the CURRENT run by id, not by a
  // "created more than N seconds ago" time window — a time window
  // incorrectly excludes genuinely-previous runs created in quick
  // succession (e.g. a fast test suite, or back-to-back manual refreshes),
  // and conceptually it's excluding the wrong thing: we want "not this run",
  // not "not recent".
  const currentRun = await database.searchRun.findUniqueOrThrow({
    where: { id: searchRunId },
  });

  const previousRuns = await database.searchRun.findMany({
    where: {
      savedSearchId: currentRun.savedSearchId,
      id: { not: searchRunId },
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
