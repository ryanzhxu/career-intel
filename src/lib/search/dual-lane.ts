/**
 * Dual-lane search orchestration (T-39).
 *
 * Runs a "local" search and a "relocation" search side by side and returns
 * comparable stats for each — WITHOUT ever merging the two lanes' listings
 * into one array (hard rule 6 of this task's brief) and WITHOUT ever letting
 * a compensation median slip in an undisclosed/estimated figure (hard rule
 * 3 — see computeCompensationStats below, the single most important
 * function in this file).
 *
 * This module never reimplements search — it calls the real runSearch()
 * from src/lib/search/run.ts twice, once per lane, and reads back what that
 * pipeline actually persisted.
 */
import type { PrismaClient } from '@prisma/client';
import { db as defaultDb } from '@/lib/db';
import { runSearch } from '@/lib/search/run';
import { getEntitlements } from '@/lib/entitlements';
import { getCorridor } from '@/lib/corridor';
import type { CompensationBasis } from '@/lib/types';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface LaneCriteria {
  keywords: string[];
  location?: string;
  countryCode?: string;
}

export interface DualLaneSearchParams {
  savedSearchId?: string;
  local: LaneCriteria;
  /** countryCode is required for the relocation lane — a corridor lookup needs a real destination. */
  relocation: LaneCriteria & { countryCode: string };
}

export interface GatePassRate {
  eligible: number;
  blocked: number;
  needsReview: number;
  total: number;
}

/** basis label for a computed median: 'mixed' when both posted and recruiter figures contributed. */
export type MedianBasis = 'posted' | 'recruiter' | 'mixed' | 'insufficient-data';

export interface CompensationStats {
  /** Full count breakdown across all 4 basis values, so under-disclosure is visible, never hidden. */
  basisDistribution: Record<CompensationBasis, number>;
  /** Never computed from 'market-estimate' or 'not-disclosed'. Null when disclosed data is insufficient. */
  medianAmount: number | null;
  medianBasis: MedianBasis;
  currency: string | null;
}

export interface LaneStats {
  mode: string;
  searchRunId: string;
  listingsCount: number;
  gatePassRate: GatePassRate;
  compensation: CompensationStats;
  corridor: { originCountry: string; destinationCountry: string; status: string } | null;
}

export interface DualLaneDeltas {
  /** relocation.listingsCount - local.listingsCount */
  listingsCountDelta: number;
  /** relocation eligible-fraction minus local eligible-fraction; null if either lane has zero listings. */
  eligibleRateDelta: number | null;
  compensation: {
    /** relocation.medianAmount - local.medianAmount; null unless both sides are comparable (see `comparable`). */
    medianAmountDelta: number | null;
    /** basis label this delta was computed from; 'insufficient-data' whenever `comparable` is false. */
    basis: MedianBasis;
    /** currency the delta is expressed in; null whenever `comparable` is false. */
    currency: string | null;
    /** false when either lane lacks a real median or the two lanes' medians are in different currencies — comparing them would be dishonest, so no numeric delta is produced. */
    comparable: boolean;
  };
}

export interface DualLaneSearchResult {
  local: LaneStats;
  relocation: LaneStats;
  deltas: DualLaneDeltas;
}

/** Thrown when the tenant's plan does not include dual-lane search. Carries a user-facing reason string. */
export class DualLaneNotEntitledError extends Error {
  constructor(public readonly reason: string) {
    super(reason);
    this.name = 'DualLaneNotEntitledError';
  }
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

const GATE_STATUS_ELIGIBLE = 'eligible';
const GATE_STATUS_BLOCKED = 'blocked';
const GATE_STATUS_NEEDS_REVIEW = 'needs-review';

export async function runDualLaneSearch(
  tenantId: string,
  userId: string,
  params: DualLaneSearchParams,
  database: PrismaClient = defaultDb
): Promise<DualLaneSearchResult> {
  // Entitlement check happens BEFORE any work — no SearchRun row is ever
  // created for a tenant whose plan doesn't include dual-lane search.
  const entitlements = await getEntitlements(tenantId);
  if (!entitlements.dualLaneSearch) {
    throw new DualLaneNotEntitledError(
      'Dual-lane search is not included in this plan. Upgrade to a plan with dual-lane search to compare local and relocation opportunities side by side.'
    );
  }

  // Call the real runSearch() twice — once per lane. Each call produces its
  // own SearchRun row; the two lanes' listings are never combined.
  const localRun = await runSearch(
    tenantId,
    userId,
    {
      keywords: params.local.keywords,
      location: params.local.location,
      countryCode: params.local.countryCode,
      mode: 'local',
      savedSearchId: params.savedSearchId,
    },
    database
  );

  const relocationRun = await runSearch(
    tenantId,
    userId,
    {
      keywords: params.relocation.keywords,
      location: params.relocation.location,
      countryCode: params.relocation.countryCode,
      mode: 'relocation',
      savedSearchId: params.savedSearchId,
    },
    database
  );

  // Corridor lookup, relocation lane only. Origin defaults to the local
  // lane's countryCode — the most natural "where the user is searching
  // from" for a relocation comparison. If the local lane didn't supply a
  // countryCode, there is no honest origin to look up, so corridor stays
  // null rather than guessing one.
  let corridor: LaneStats['corridor'] = null;
  if (params.local.countryCode) {
    const corridorResult = await getCorridor(database, params.local.countryCode, params.relocation.countryCode);
    corridor = {
      originCountry: params.local.countryCode,
      destinationCountry: params.relocation.countryCode,
      status: corridorResult.status,
    };
  }

  const local = await buildLaneStats(database, tenantId, 'local', localRun.searchRunId, null);
  const relocation = await buildLaneStats(database, tenantId, 'relocation', relocationRun.searchRunId, corridor);

  const deltas = buildDeltas(local, relocation);

  return { local, relocation, deltas };
}

// ---------------------------------------------------------------------------
// Lane stats
// ---------------------------------------------------------------------------

async function buildLaneStats(
  database: PrismaClient,
  tenantId: string,
  mode: string,
  searchRunId: string,
  corridor: LaneStats['corridor']
): Promise<LaneStats> {
  // Tenant-scoped: every listing counted for this lane comes from an
  // OpportunityAssessment row filtered by BOTH tenantId and searchRunId.
  const assessments = await database.opportunityAssessment.findMany({
    where: { tenantId, searchRunId },
    select: { jobListingId: true, overallGateStatus: true },
  });

  const gatePassRate: GatePassRate = {
    eligible: 0,
    blocked: 0,
    needsReview: 0,
    total: assessments.length,
  };
  for (const assessment of assessments) {
    if (assessment.overallGateStatus === GATE_STATUS_ELIGIBLE) gatePassRate.eligible++;
    else if (assessment.overallGateStatus === GATE_STATUS_BLOCKED) gatePassRate.blocked++;
    else if (assessment.overallGateStatus === GATE_STATUS_NEEDS_REVIEW) gatePassRate.needsReview++;
  }

  const jobListingIds = assessments.map((assessment) => assessment.jobListingId);

  // CompensationRecord has no tenantId column of its own (prisma/schema.prisma
  // is frozen and defines it that way — a listing is canonical/shared, not
  // tenant-owned). It is scoped here indirectly through jobListingIds that
  // were already filtered by tenantId above — the same pattern
  // src/app/api/listings/[id]/route.ts uses to prove tenant access to a
  // JobListing via its OpportunityAssessment row.
  const compensationRecords =
    jobListingIds.length > 0
      ? await database.compensationRecord.findMany({
          where: { jobListingId: { in: jobListingIds } },
          select: { basis: true, minAmount: true, maxAmount: true, currency: true },
        })
      : [];

  const compensation = computeCompensationStats(compensationRecords);

  return {
    mode,
    searchRunId,
    listingsCount: jobListingIds.length,
    gatePassRate,
    compensation,
    corridor,
  };
}

// ---------------------------------------------------------------------------
// Compensation stats — the single easiest place in this codebase to
// accidentally violate the product's sharpest rule: never present an
// estimate as a posted figure.
// ---------------------------------------------------------------------------

interface CompRecordLite {
  basis: string;
  minAmount: number | null;
  maxAmount: number | null;
  currency: string | null;
}

function emptyBasisDistribution(): Record<CompensationBasis, number> {
  return {
    posted: 0,
    recruiter: 0,
    'market-estimate': 0,
    'not-disclosed': 0,
  };
}

function midpoint(min: number | null, max: number | null): number | null {
  if (min !== null && max !== null) return (min + max) / 2;
  if (min !== null) return min;
  if (max !== null) return max;
  return null;
}

function median(sortedAmounts: number[]): number {
  const mid = Math.floor(sortedAmounts.length / 2);
  return sortedAmounts.length % 2 !== 0
    ? sortedAmounts[mid]
    : (sortedAmounts[mid - 1] + sortedAmounts[mid]) / 2;
}

export function computeCompensationStats(records: CompRecordLite[]): CompensationStats {
  // Rule 4: basisDistribution ALWAYS shows the full count breakdown across
  // all 4 basis values, so under-disclosure is visible, never hidden.
  const basisDistribution = emptyBasisDistribution();
  for (const record of records) {
    if (record.basis in basisDistribution) {
      basisDistribution[record.basis as CompensationBasis]++;
    }
  }

  // Rule 3: medianAmount is computed ONLY over listings whose basis is
  // 'posted' or 'recruiter' — 'market-estimate' and 'not-disclosed' are
  // NEVER included, and 'not-disclosed' is NEVER treated as zero. A
  // disclosed-basis record with no parseable amount (e.g. a recruiter
  // basis with no figure attached) contributes to basisDistribution above
  // but cannot contribute a number here — it is filtered out below rather
  // than guessed.
  const disclosedWithAmount = records
    .filter((r) => r.basis === 'posted' || r.basis === 'recruiter')
    .map((r) => ({ basis: r.basis as 'posted' | 'recruiter', currency: r.currency, amount: midpoint(r.minAmount, r.maxAmount) }))
    .filter((r): r is { basis: 'posted' | 'recruiter'; currency: string | null; amount: number } => r.amount !== null);

  // Rule 5: fewer than 2 disclosed-basis listings -> null / 'insufficient-data'.
  if (disclosedWithAmount.length < 2) {
    return { basisDistribution, medianAmount: null, medianBasis: 'insufficient-data', currency: null };
  }

  // Blending different currencies into one median would silently
  // misrepresent the figure, so the median is computed only over the
  // largest single-currency group among the disclosed records.
  const byCurrency = new Map<string | null, typeof disclosedWithAmount>();
  for (const r of disclosedWithAmount) {
    const list = byCurrency.get(r.currency) ?? [];
    list.push(r);
    byCurrency.set(r.currency, list);
  }
  let bestGroup: typeof disclosedWithAmount = [];
  for (const group of byCurrency.values()) {
    if (group.length > bestGroup.length) bestGroup = group;
  }

  if (bestGroup.length < 2) {
    return { basisDistribution, medianAmount: null, medianBasis: 'insufficient-data', currency: null };
  }

  const amounts = bestGroup.map((r) => r.amount).sort((a, b) => a - b);
  const medianAmount = median(amounts);

  const basesInGroup = new Set(bestGroup.map((r) => r.basis));
  const medianBasis: MedianBasis =
    basesInGroup.size > 1 ? 'mixed' : (basesInGroup.values().next().value as 'posted' | 'recruiter');

  return {
    basisDistribution,
    medianAmount,
    medianBasis,
    currency: bestGroup[0].currency,
  };
}

// ---------------------------------------------------------------------------
// Deltas
// ---------------------------------------------------------------------------

function buildDeltas(local: LaneStats, relocation: LaneStats): DualLaneDeltas {
  const listingsCountDelta = relocation.listingsCount - local.listingsCount;

  const localRate = local.gatePassRate.total > 0 ? local.gatePassRate.eligible / local.gatePassRate.total : null;
  const relocationRate =
    relocation.gatePassRate.total > 0 ? relocation.gatePassRate.eligible / relocation.gatePassRate.total : null;
  const eligibleRateDelta = localRate !== null && relocationRate !== null ? relocationRate - localRate : null;

  // A compensation delta is only honest when BOTH lanes produced a real
  // median (not 'insufficient-data') expressed in the SAME currency. Any
  // other case returns null rather than a misleading number — this delta
  // carries its own basis/currency label, per the task brief, precisely so
  // a caller can never mistake it for a directly-comparable figure when it
  // is not.
  const bothHaveMedians = local.compensation.medianAmount !== null && relocation.compensation.medianAmount !== null;
  const sameCurrency =
    local.compensation.currency !== null && local.compensation.currency === relocation.compensation.currency;
  const comparable = bothHaveMedians && sameCurrency;

  const medianAmountDelta = comparable
    ? (relocation.compensation.medianAmount as number) - (local.compensation.medianAmount as number)
    : null;

  const basis: MedianBasis = comparable
    ? local.compensation.medianBasis === relocation.compensation.medianBasis
      ? local.compensation.medianBasis
      : 'mixed'
    : 'insufficient-data';

  return {
    listingsCountDelta,
    eligibleRateDelta,
    compensation: {
      medianAmountDelta,
      basis,
      currency: comparable ? local.compensation.currency : null,
      comparable,
    },
  };
}
