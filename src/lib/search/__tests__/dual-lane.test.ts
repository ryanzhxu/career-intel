/**
 * Real orchestration tests for runDualLaneSearch() / POST /api/search/dual
 * (src/lib/search/dual-lane.ts, src/app/api/search/dual/route.ts — the
 * files this task owns).
 *
 * Every test below calls the REAL exported runDualLaneSearch(), the REAL
 * exported computeCompensationStats(), or the REAL route POST handler, and
 * reads back what actually got persisted. Nothing here hand-writes the
 * expected DB rows or response shape and asserts on that same hand-written
 * data — that exact anti-pattern already broke two earlier tasks in this
 * project (T-17, T-27; see DECISIONS.md) and is not repeated here.
 *
 * Only the connector layer (src/lib/connectors/registry getConnector) and,
 * for the route-level test, requireTenant() are mocked — the same pattern
 * already used in src/lib/search/__tests__/orchestration.test.ts and
 * api.test.ts. Everything downstream (real runSearch pipeline, real Prisma
 * queries, real Zod validation, real HTTP status codes) runs for real.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { db } from '@/lib/db';
import { runDualLaneSearch, computeCompensationStats } from '@/lib/search/dual-lane';
import type { FetchMeta } from '@/lib/connectors/types';

vi.mock('@/lib/connectors/registry', () => ({ getConnector: vi.fn() }));
import { getConnector } from '@/lib/connectors/registry';

vi.mock('@/lib/tenant', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/tenant')>();
  return { ...actual, requireTenant: vi.fn() };
});
import { requireTenant, UnauthorizedError } from '@/lib/tenant';

import { POST as dualSearchPOST } from '@/app/api/search/dual/route';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

let jobCounter = 0;

/** Payload shaped for normalizeRawListing's DEFAULT (non-greenhouse) branch. */
function job(overrides: Record<string, unknown> = {}) {
  jobCounter += 1;
  return {
    id: `job-${jobCounter}`,
    title: 'Software Engineer',
    company_name: `Company ${jobCounter}`,
    location: 'Remote',
    description: 'We are hiring.',
    posted_at: null,
    apply_url: null,
    ...overrides,
  };
}

function baseMeta(itemsReturned: number): FetchMeta {
  return {
    queriesIssued: 1,
    itemsReturned,
    rateLimited: false,
    truncated: false,
    fetchedAt: new Date().toISOString(),
    blindSpots: [],
  };
}

function makeConnector(key: string) {
  const searchFn = vi.fn();
  const connector = {
    key,
    authBasis: 'public-api' as const,
    search: searchFn,
    toRawListing: (item: unknown) => {
      const i = item as Record<string, unknown>;
      return { externalId: i.id as string, payload: i };
    },
  };
  return { connector, searchFn };
}

const GATE_KEYS = [
  'work_authorization',
  'license',
  'language',
  'location',
  'salary_floor',
  'employment_type',
  'seniority',
];

async function seedDualLanePlans() {
  // 'free' deliberately does NOT include 'dual' — matches the product's
  // real plan shape (see src/lib/__tests__/entitlements.test.ts).
  await db.plan.create({
    data: {
      key: 'free',
      displayName: 'Scan',
      features: { resultsPerRefresh: 1000, savedSearches: 100, modes: ['local'] },
    },
  });
  await db.plan.create({
    data: {
      key: 'focus',
      displayName: 'Focus',
      features: { resultsPerRefresh: 1000, savedSearches: 100, modes: ['local', 'relocation', 'dual'] },
    },
  });
}

async function grantDualLaneEntitlement(tenantId: string) {
  await db.subscription.create({
    data: {
      tenantId,
      planKey: 'focus',
      term: 'month',
      status: 'active',
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });
}

// ---------------------------------------------------------------------------

describe('dual-lane search orchestration', () => {
  let tenantId: string;
  let userId: string;

  beforeEach(async () => {
    vi.mocked(getConnector).mockReset();
    vi.mocked(requireTenant).mockReset();
    jobCounter = 0;

    // Clean up in FK-safe order — same list as orchestration.test.ts /
    // api.test.ts, this test file gets its own isolated database.
    await db.gateEvaluation.deleteMany({});
    await db.factorScore.deleteMany({});
    await db.coverageLog.deleteMany({});
    await db.opportunityAssessment.deleteMany({});
    await db.compensationRecord.deleteMany({});
    await db.listingSourceLink.deleteMany({});
    await db.jobListing.deleteMany({});
    await db.sourceQuery.deleteMany({});
    await db.rawListing.deleteMany({});
    await db.searchRun.deleteMany({});
    await db.savedSearch.deleteMany({});
    await db.eligibilityDeclaration.deleteMany({});
    await db.evidenceItem.deleteMany({});
    await db.usageCounter.deleteMany({});
    await db.user.deleteMany({});
    await db.subscription.deleteMany({});
    await db.plan.deleteMany({});
    await db.source.deleteMany({});
    await db.gateRule.deleteMany({});
    await db.tenant.deleteMany({});

    const tenant = await db.tenant.create({ data: { name: 'Test Tenant' } });
    tenantId = tenant.id;
    const user = await db.user.create({
      data: { tenantId, email: 'test@example.com', name: 'Test User' },
    });
    userId = user.id;

    for (const key of GATE_KEYS) {
      await db.gateRule.create({
        data: {
          key,
          label: key.replace(/_/g, ' ').toUpperCase(),
          appliesTo: 'jobListing',
          evaluatorKey: key,
          description: `Gate rule for ${key}`,
        },
      });
    }

    await seedDualLanePlans();
  });

  // -------------------------------------------------------------------
  // Structural rules: two distinct SearchRun rows, never merged
  // -------------------------------------------------------------------
  describe('two lanes produce two distinct SearchRun rows and are never merged', () => {
    beforeEach(async () => {
      await grantDualLaneEntitlement(tenantId);
    });

    it('runDualLaneSearch: local and relocation each get their own real SearchRun and listing set', async () => {
      await db.source.create({
        data: { key: 'src-a', displayName: 'Source A', authBasis: 'public-api', enabled: true },
      });

      const { connector, searchFn } = makeConnector('src-a');
      vi.mocked(getConnector).mockImplementation((key: string) => {
        if (key !== 'src-a') throw new Error(`Unknown connector: ${key}`);
        return connector as never;
      });

      // Call order inside runDualLaneSearch is local first, then relocation.
      searchFn.mockResolvedValueOnce({
        raw: [job({ id: 'local-1', title: 'Local Backend Engineer', company_name: 'Local Co' })],
        meta: baseMeta(1),
      });
      searchFn.mockResolvedValueOnce({
        raw: [
          job({ id: 'reloc-1', title: 'Relocation Backend Engineer', company_name: 'Reloc Co' }),
          job({ id: 'reloc-2', title: 'Relocation Frontend Engineer', company_name: 'Reloc Co 2' }),
        ],
        meta: baseMeta(2),
      });

      const result = await runDualLaneSearch(tenantId, userId, {
        local: { keywords: ['engineer'], countryCode: 'US' },
        relocation: { keywords: ['engineer'], countryCode: 'DE' },
      });

      // Distinct real SearchRun ids.
      expect(result.local.searchRunId).not.toBe(result.relocation.searchRunId);
      expect(result.local.mode).toBe('local');
      expect(result.relocation.mode).toBe('relocation');

      // Real DB rows, not response-shape theater.
      const runs = await db.searchRun.findMany({ where: { tenantId } });
      expect(runs.length).toBe(2);
      const runIds = runs.map((r) => r.id).sort();
      expect(runIds).toEqual([result.local.searchRunId, result.relocation.searchRunId].sort());
      for (const run of runs) {
        expect(run.status).toBe('completed');
      }

      // Lane listing counts match real, independently-scoped DB queries.
      expect(result.local.listingsCount).toBe(1);
      expect(result.relocation.listingsCount).toBe(2);

      const localAssessments = await db.opportunityAssessment.findMany({
        where: { searchRunId: result.local.searchRunId },
      });
      const relocationAssessments = await db.opportunityAssessment.findMany({
        where: { searchRunId: result.relocation.searchRunId },
      });
      expect(localAssessments.length).toBe(1);
      expect(relocationAssessments.length).toBe(2);

      // Hard rule 6: never merge the two lanes' listings into one array
      // anywhere in the response — no combined/merged key exists, and the
      // two lanes' real jobListingId sets are disjoint.
      expect(result).not.toHaveProperty('listings');
      expect(result).not.toHaveProperty('allListings');
      const localJobListingIds = new Set(localAssessments.map((a) => a.jobListingId));
      const relocationJobListingIds = new Set(relocationAssessments.map((a) => a.jobListingId));
      for (const id of localJobListingIds) {
        expect(relocationJobListingIds.has(id)).toBe(false);
      }
    });
  });

  // -------------------------------------------------------------------
  // Entitlement gating: dualLaneSearch:false
  // -------------------------------------------------------------------
  describe('dualLaneSearch:false is rejected before any work happens', () => {
    beforeEach(() => {
      // No subscription created -> getEntitlements falls back to the
      // 'free' plan, whose features.modes does NOT include 'dual'.
      vi.mocked(requireTenant).mockResolvedValue({ tenantId, userId });
      vi.mocked(getConnector).mockImplementation(() => {
        throw new Error('should never be called when dualLaneSearch is disabled');
      });
    });

    it('POST /api/search/dual returns a non-200 response with a reason, and creates ZERO SearchRun rows', async () => {
      await db.source.create({
        data: { key: 'src-a', displayName: 'Source A', authBasis: 'public-api', enabled: true },
      });

      const req = new Request('http://localhost/api/search/dual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          local: { keywords: ['engineer'], countryCode: 'US' },
          relocation: { keywords: ['engineer'], countryCode: 'DE' },
        }),
      });

      const res = await dualSearchPOST(req);
      expect(res.status).not.toBe(200);
      expect(res.status).toBe(403);

      const body = await res.json();
      expect(typeof body.reason).toBe('string');
      expect(body.reason.length).toBeGreaterThan(0);

      // Real DB proof, not just the response body: zero SearchRun rows for
      // this tenant (in fact, zero for the whole isolated test DB).
      expect(await db.searchRun.count()).toBe(0);
      expect(await db.opportunityAssessment.count()).toBe(0);

      // No source was ever queried — the entitlement check happened first.
      expect(getConnector).not.toHaveBeenCalled();
    });
  });

  // -------------------------------------------------------------------
  // Insufficient disclosed-basis data, end-to-end through the real pipeline
  // -------------------------------------------------------------------
  describe('a lane with fewer than 2 disclosed-basis listings', () => {
    beforeEach(async () => {
      await grantDualLaneEntitlement(tenantId);
    });

    it('runDualLaneSearch: a single posted-salary listing yields medianAmount null and medianBasis insufficient-data', async () => {
      await db.source.create({
        data: { key: 'src-a', displayName: 'Source A', authBasis: 'public-api', enabled: true },
      });

      const { connector, searchFn } = makeConnector('src-a');
      vi.mocked(getConnector).mockImplementation((key: string) => {
        if (key !== 'src-a') throw new Error(`Unknown connector: ${key}`);
        return connector as never;
      });

      // Exactly one listing with a real, parseable posted salary -> the
      // real pipeline (parseCompensation + run.ts) writes exactly one
      // CompensationRecord with basis 'posted'. One disclosed-basis record
      // is still fewer than 2.
      searchFn.mockResolvedValueOnce({
        raw: [
          job({
            id: 'local-1',
            title: 'Backend Engineer',
            description: 'We are hiring a Backend Engineer. £100,000 per year, gross.',
          }),
        ],
        meta: baseMeta(1),
      });
      // Relocation lane: no listings at all.
      searchFn.mockResolvedValueOnce({ raw: [], meta: baseMeta(0) });

      const result = await runDualLaneSearch(tenantId, userId, {
        local: { keywords: ['engineer'] },
        relocation: { keywords: ['engineer'], countryCode: 'DE' },
      });

      expect(result.local.compensation.medianAmount).toBeNull();
      expect(result.local.compensation.medianBasis).toBe('insufficient-data');
      expect(result.local.compensation.basisDistribution.posted).toBe(1);
      expect(result.local.compensation.currency).toBeNull();

      // Real DB proof: exactly one CompensationRecord, basis 'posted'.
      const records = await db.compensationRecord.findMany({});
      expect(records.length).toBe(1);
      expect(records[0].basis).toBe('posted');

      // Deltas must not fabricate a comparison either.
      expect(result.deltas.compensation.comparable).toBe(false);
      expect(result.deltas.compensation.medianAmountDelta).toBeNull();
    });
  });

  // -------------------------------------------------------------------
  // Real-DB proof that market-estimate/not-disclosed never leak into the
  // median, using two real runDualLaneSearch calls against the same
  // JobListing plus realistic additional CompensationRecord observations
  // (a listing legitimately accumulates more than one compensation
  // observation over time — see CompensationRecord.observedAt).
  // -------------------------------------------------------------------
  describe('a lane with a mix of posted/recruiter/market-estimate/not-disclosed records', () => {
    beforeEach(async () => {
      await grantDualLaneEntitlement(tenantId);
    });

    it('runDualLaneSearch: basisDistribution shows the full mix; medianAmount excludes market-estimate and not-disclosed', async () => {
      await db.source.create({
        data: { key: 'src-a', displayName: 'Source A', authBasis: 'public-api', enabled: true },
      });

      const { connector, searchFn } = makeConnector('src-a');
      vi.mocked(getConnector).mockImplementation((key: string) => {
        if (key !== 'src-a') throw new Error(`Unknown connector: ${key}`);
        return connector as never;
      });

      const salaryListing = job({
        id: 'local-1',
        title: 'Backend Engineer',
        description: 'We are hiring a Backend Engineer. £100,000 per year, gross.',
      });

      // First runDualLaneSearch: real pipeline writes one 'posted' record.
      searchFn.mockResolvedValueOnce({ raw: [salaryListing], meta: baseMeta(1) });
      searchFn.mockResolvedValueOnce({ raw: [], meta: baseMeta(0) });

      const first = await runDualLaneSearch(tenantId, userId, {
        local: { keywords: ['engineer'] },
        relocation: { keywords: ['engineer'], countryCode: 'DE' },
      });

      const firstAssessment = await db.opportunityAssessment.findFirstOrThrow({
        where: { searchRunId: first.local.searchRunId },
      });
      const jobListingId = firstAssessment.jobListingId;

      // Add realistic additional observations on the SAME real JobListing:
      // a recruiter figure close to the posted one (must count toward the
      // median), a wildly-different market-estimate, and a not-disclosed
      // record with no amount at all. All three are real DB rows the real
      // buildLaneStats() query will read on the next call.
      await db.compensationRecord.create({
        data: {
          jobListingId,
          minAmount: 140000,
          maxAmount: 140000,
          currency: 'GBP',
          period: 'year',
          basis: 'recruiter',
          grossOrNet: null,
          includesBonus: false,
          observedAt: new Date(),
        },
      });
      await db.compensationRecord.create({
        data: {
          jobListingId,
          minAmount: 5000000,
          maxAmount: 5000000,
          currency: 'GBP',
          period: 'year',
          basis: 'market-estimate',
          grossOrNet: null,
          includesBonus: false,
          observedAt: new Date(),
        },
      });
      await db.compensationRecord.create({
        data: {
          jobListingId,
          minAmount: null,
          maxAmount: null,
          currency: null,
          period: null,
          basis: 'not-disclosed',
          grossOrNet: null,
          includesBonus: false,
          observedAt: new Date(),
        },
      });

      // Second real runDualLaneSearch call: same listing (same dedupeKey,
      // upserted to the same real JobListing row) under a fresh SearchRun,
      // whose real buildLaneStats() query now reads all 4 records above
      // plus the new 'posted' record this second pipeline run itself adds.
      searchFn.mockResolvedValueOnce({ raw: [salaryListing], meta: baseMeta(1) });
      searchFn.mockResolvedValueOnce({ raw: [], meta: baseMeta(0) });

      const second = await runDualLaneSearch(tenantId, userId, {
        local: { keywords: ['engineer'] },
        relocation: { keywords: ['engineer'], countryCode: 'DE' },
      });

      const dist = second.local.compensation.basisDistribution;
      // Rule 4: full breakdown across all 4 basis values, nothing hidden.
      expect(dist.posted).toBeGreaterThanOrEqual(2); // original + second-run posted record
      expect(dist.recruiter).toBe(1);
      expect(dist['market-estimate']).toBe(1);
      expect(dist['not-disclosed']).toBe(1);

      // Rule 3: medianAmount must be in the posted/recruiter range
      // (£100k-£140k), nowhere near the £5,000,000 market-estimate outlier
      // — proving that record was excluded, not blended in.
      expect(second.local.compensation.medianAmount).not.toBeNull();
      expect(second.local.compensation.medianAmount as number).toBeGreaterThanOrEqual(100000);
      expect(second.local.compensation.medianAmount as number).toBeLessThanOrEqual(140000);
      expect(second.local.compensation.medianBasis).not.toBe('insufficient-data');
      expect(second.local.compensation.currency).toBe('GBP');
    });
  });

  // -------------------------------------------------------------------
  // computeCompensationStats — the exact rule 3/4/5 arithmetic, tested
  // directly (real exported function of dual-lane.ts). The real pipeline
  // (parseCompensation, called from the frozen-adjacent run.ts) can only
  // ever produce basis 'posted' or write no record at all — it never
  // produces 'recruiter' or 'market-estimate' — so exercising the FULL
  // 4-way basis mix in one deterministic pass is done directly against the
  // real compute function, which is the exact unit responsible for the
  // hard rule under test.
  // -------------------------------------------------------------------
  describe('computeCompensationStats — median exclusion rules', () => {
    it('basisDistribution shows all 4 counts; medianAmount is computed only from the posted/recruiter subset', () => {
      const result = computeCompensationStats([
        { basis: 'posted', minAmount: 100000, maxAmount: 100000, currency: 'USD' },
        { basis: 'posted', minAmount: 120000, maxAmount: 120000, currency: 'USD' },
        { basis: 'recruiter', minAmount: 110000, maxAmount: 110000, currency: 'USD' },
        { basis: 'market-estimate', minAmount: 999999, maxAmount: 999999, currency: 'USD' },
        { basis: 'not-disclosed', minAmount: null, maxAmount: null, currency: null },
        { basis: 'not-disclosed', minAmount: null, maxAmount: null, currency: null },
      ]);

      expect(result.basisDistribution).toEqual({
        posted: 2,
        recruiter: 1,
        'market-estimate': 1,
        'not-disclosed': 2,
      });

      // Median of [100000, 110000, 120000] (posted+recruiter only) = 110000.
      expect(result.medianAmount).toBe(110000);
      expect(result.medianBasis).toBe('mixed');
      expect(result.currency).toBe('USD');
    });

    it('fewer than 2 disclosed-basis records -> medianAmount null, medianBasis insufficient-data, even with other basis values present', () => {
      const result = computeCompensationStats([
        { basis: 'posted', minAmount: 100000, maxAmount: 100000, currency: 'USD' },
        { basis: 'market-estimate', minAmount: 999999, maxAmount: 999999, currency: 'USD' },
        { basis: 'not-disclosed', minAmount: null, maxAmount: null, currency: null },
        { basis: 'not-disclosed', minAmount: null, maxAmount: null, currency: null },
      ]);

      expect(result.basisDistribution.posted).toBe(1);
      expect(result.basisDistribution['not-disclosed']).toBe(2);
      expect(result.medianAmount).toBeNull();
      expect(result.medianBasis).toBe('insufficient-data');
      expect(result.currency).toBeNull();
    });

    it('not-disclosed is never treated as zero: a not-disclosed record cannot rescue an otherwise-insufficient lane', () => {
      const result = computeCompensationStats([
        { basis: 'posted', minAmount: 100000, maxAmount: 100000, currency: 'USD' },
        { basis: 'not-disclosed', minAmount: null, maxAmount: null, currency: null },
      ]);

      // Only 1 disclosed-basis record -> insufficient-data, NOT a median
      // that silently averaged in a zero for the not-disclosed row.
      expect(result.medianAmount).toBeNull();
      expect(result.medianBasis).toBe('insufficient-data');
    });

    it('mismatched currencies among disclosed records are never blended into one median', () => {
      const result = computeCompensationStats([
        { basis: 'posted', minAmount: 100000, maxAmount: 100000, currency: 'USD' },
        { basis: 'recruiter', minAmount: 90000, maxAmount: 90000, currency: 'EUR' },
      ]);

      // Two disclosed records, but no single-currency group of size >= 2 —
      // computing one number across USD and EUR would misrepresent it.
      expect(result.medianAmount).toBeNull();
      expect(result.medianBasis).toBe('insufficient-data');
    });
  });

  // -------------------------------------------------------------------
  // Identity resolution
  // -------------------------------------------------------------------
  describe('identity resolution', () => {
    it('POST /api/search/dual returns 401 when requireTenant rejects (no session)', async () => {
      vi.mocked(requireTenant).mockRejectedValue(new UnauthorizedError());

      const req = new Request('http://localhost/api/search/dual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          local: { keywords: ['engineer'] },
          relocation: { keywords: ['engineer'], countryCode: 'DE' },
        }),
      });

      const res = await dualSearchPOST(req);
      expect(res.status).toBe(401);
      expect(await db.searchRun.count()).toBe(0);
    });
  });
});
