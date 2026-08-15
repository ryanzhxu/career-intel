/**
 * Coverage log writer — records what sources were searched and what was missed.
 *
 * Called by T-17 search orchestration with:
 * ```
 * writeCoverageLog(db, {
 *   tenantId: string,
 *   searchRunId: string,
 *   results: Array<{
 *     sourceKey: string,
 *     sourceDisplayName: string,
 *     authBasis: AuthBasis,
 *     meta: FetchMeta | null  // null if source threw before producing meta
 *   }>
 * })
 * ```
 * Writes exactly ONE CoverageLog row per SearchRun, never updates an existing one.
 * Every source in results[] becomes either a successful entry or a blind spot.
 * Do not require T-17 to pre-format or aggregate anything.
 */

import type { AuthBasis, FetchMeta } from '@/lib/types';
import type { PrismaClient } from '@prisma/client';
import type { Prisma } from '@prisma/client';

export const DISCLAIMER_VERSION = 'v1';

/**
 * Represents one source's participation in a search run.
 * Used internally and in the CoverageLog.sourcesSearched JSON array.
 */
type SourceSearched = {
  key: string;
  displayName: string;
  authBasis: AuthBasis;
  fetchedAt: string;
  itemsReturned: number;
  rateLimited: boolean;
  truncated: boolean;
};

/**
 * Parameters for writeCoverageLog, exactly as T-17 provides them.
 */
interface WriteCoverageLogParams {
  tenantId: string;
  searchRunId: string;
  results: Array<{
    sourceKey: string;
    sourceDisplayName: string;
    authBasis: AuthBasis;
    meta: FetchMeta | null;
  }>;
}

/**
 * Writes a coverage log for a completed search run.
 * Aggregates source metadata, blind spots, and query statistics.
 * If a source has no meta (threw), it still appears as a blind spot.
 */
export async function writeCoverageLog(
  db: PrismaClient,
  params: WriteCoverageLogParams
): Promise<void> {
  const { tenantId, searchRunId, results } = params;

  const sourcesSearched: SourceSearched[] = [];
  const allBlindSpots: string[] = [];
  let totalQueriesIssued = 0;
  let totalListingsRetrieved = 0;
  const authBasisCounts: Record<string, number> = {};

  // Process each source result
  for (const result of results) {
    if (result.meta) {
      // Source succeeded: record its metrics
      sourcesSearched.push({
        key: result.sourceKey,
        displayName: result.sourceDisplayName,
        authBasis: result.authBasis,
        fetchedAt: result.meta.fetchedAt,
        itemsReturned: result.meta.itemsReturned,
        rateLimited: result.meta.rateLimited,
        truncated: result.meta.truncated,
      });

      totalQueriesIssued += result.meta.queriesIssued;
      totalListingsRetrieved += result.meta.itemsReturned;

      // Collect blind spots from this source
      if (result.meta.blindSpots && result.meta.blindSpots.length > 0) {
        allBlindSpots.push(...result.meta.blindSpots);
      }

      // Count auth basis for summary
      authBasisCounts[result.authBasis] = (authBasisCounts[result.authBasis] ?? 0) + 1;
    } else {
      // Source failed: record it as a blind spot
      allBlindSpots.push(
        `${result.sourceDisplayName} could not be searched (source connector error).`
      );
      authBasisCounts[result.authBasis] = (authBasisCounts[result.authBasis] ?? 0) + 1;
    }
  }

  // De-duplicate blind spots while preserving order
  const deduplicatedBlindSpots = Array.from(new Set(allBlindSpots));

  // Build auth basis summary string
  const authBasisParts: string[] = [];
  for (const [basis, count] of Object.entries(authBasisCounts)) {
    const basisLabel = basis === 'public-api' ? 'public API' : basis;
    authBasisParts.push(`${count} ${basisLabel} source${count > 1 ? 's' : ''}`);
  }
  const authBasisSummary = authBasisParts.join(', ');

  // Write the coverage log
  // Note: Prisma's Json field type expects objects, not arrays at top level.
  // We store arrays as properties of an object.
  await db.coverageLog.create({
    data: {
      searchRunId,
      sourcesSearched: { sources: sourcesSearched } as Prisma.InputJsonValue,
      authBasisSummary,
      queriesIssued: totalQueriesIssued,
      listingsRetrieved: totalListingsRetrieved,
      blindSpots: { spots: deduplicatedBlindSpots } as Prisma.InputJsonValue,
      disclaimerVersion: DISCLAIMER_VERSION,
    },
  });
}

/**
 * Formats a coverage log for user display.
 * Names every source, shows timestamps, lists blind spots, includes disclaimer.
 * Never claims broad or comprehensive coverage.
 */
export function formatCoverageSummary(log: {
  sourcesSearched?: unknown;
  blindSpots?: unknown;
  disclaimerVersion?: string;
}): string {
  // Unwrap from the object wrappers used for Prisma Json storage
  const sourcesObj = log.sourcesSearched as { sources?: SourceSearched[] } | undefined;
  const sources = sourcesObj?.sources ?? [];
  const blindSpotsObj = log.blindSpots as { spots?: string[] } | undefined;
  const blindSpots = blindSpotsObj?.spots ?? [];
  const disclaimerVersion = log.disclaimerVersion as string | undefined;

  const lines: string[] = [];

  // Header
  lines.push('Search Coverage');
  lines.push('');

  // List each source with timestamp
  if (sources.length > 0) {
    lines.push('Sources searched:');
    for (const source of sources) {
      const timestamp = new Date(source.fetchedAt).toLocaleString('en-US', {
        timeZone: 'UTC',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
      lines.push(`  • ${source.displayName} (${timestamp} UTC) — ${source.itemsReturned} listing${source.itemsReturned !== 1 ? 's' : ''}`);
      if (source.rateLimited) {
        lines.push(`    (rate limited)`);
      }
      if (source.truncated) {
        lines.push(`    (results truncated at limit)`);
      }
    }
  } else {
    lines.push('No sources were searched successfully.');
  }

  lines.push('');

  // List blind spots
  if (blindSpots.length > 0) {
    lines.push('Sources not searched:');
    for (const spot of blindSpots) {
      lines.push(`  • ${spot}`);
    }
  }

  lines.push('');

  // Disclaimer
  const disclaimer =
    disclaimerVersion === 'v1'
      ? 'This search covered the named sources listed above at the times shown. It did not search job sources beyond those listed. Listings outside these sources were not seen.'
      : 'This search covered the named sources listed above at the times shown. It did not search job sources beyond those listed. Listings outside these sources were not seen.';

  lines.push(disclaimer);

  return lines.join('\n');
}

/**
 * Retrieves a coverage log for a search run.
 */
export async function getCoverageForRun(
  db: PrismaClient,
  tenantId: string,
  searchRunId: string
) {
  const log = await db.coverageLog.findUnique({
    where: { searchRunId },
  });

  if (!log) {
    return null;
  }

  // Verify the search run belongs to this tenant
  const run = await db.searchRun.findFirst({
    where: {
      id: searchRunId,
      tenantId,
    },
  });

  if (!run) {
    return null;
  }

  return log;
}
