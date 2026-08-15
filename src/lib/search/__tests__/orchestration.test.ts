/**
 * Real pipeline tests for runSearch() — the search orchestration function
 * this task owns (src/lib/search/run.ts).
 *
 * Every test in this file calls the REAL runSearch() and reads back what it
 * actually persisted. Nothing here hand-writes FactorScore/GateEvaluation/
 * CoverageLog rows and asserts on the hand-written data — that was the
 * theater this rewrite exists to replace (see T-17 escalation notes).
 *
 * The only thing mocked is the connector layer (src/lib/connectors/registry
 * getConnector) via vi.mock, so tests control exactly what "sources" return
 * without ever hitting a real network — the same pattern already used in
 * src/lib/connectors/__tests__/*.test.ts.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { db } from '@/lib/db';
import { runSearch } from '@/lib/search/run';
import { encodeLocationLimit } from '@/lib/declarations';
import type { FetchMeta } from '@/lib/connectors/types';

vi.mock('@/lib/connectors/registry', () => ({
  getConnector: vi.fn(),
}));
import { getConnector } from '@/lib/connectors/registry';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

let jobCounter = 0;

/** A raw payload shaped for normalizeRawListing's DEFAULT (non-greenhouse)
 * branch — title/company_name/location/description/posted_at/apply_url. */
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

function makeConnector(
  key: string,
  behavior: { raw?: unknown[]; metaOverrides?: Partial<FetchMeta>; error?: Error }
) {
  const searchFn = vi.fn(async () => {
    if (behavior.error) throw behavior.error;
    const raw = behavior.raw ?? [];
    return {
      raw,
      meta: {
        queriesIssued: 1,
        itemsReturned: raw.length,
        rateLimited: false,
        truncated: false,
        fetchedAt: new Date().toISOString(),
        blindSpots: [],
        ...behavior.metaOverrides,
      } satisfies FetchMeta,
    };
  });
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

function registerConnectors(map: Record<string, ReturnType<typeof makeConnector>['connector']>) {
  vi.mocked(getConnector).mockImplementation((key: string) => {
    const c = map[key];
    if (!c) throw new Error(`Unknown connector: ${key}`);
    return c as never;
  });
}

async function seedFreePlan(resultsPerRefresh: number) {
  await db.plan.upsert({
    where: { key: 'free' },
    update: { features: { resultsPerRefresh } },
    create: { key: 'free', displayName: 'Scan', features: { resultsPerRefresh } },
  });
}

async function createSource(key: string, displayName: string) {
  return db.source.create({
    data: { key, displayName, authBasis: 'public-api', enabled: true },
  });
}

function currentMonthStart(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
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

// ---------------------------------------------------------------------------

describe('runSearch — real pipeline invocations', () => {
  let tenantId: string;
  let userId: string;

  beforeEach(async () => {
    vi.mocked(getConnector).mockReset();
    jobCounter = 0;

    // Clean up in FK-safe order.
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

    // Generous default quota so most tests aren't limited by it.
    await seedFreePlan(1000);
  });

  // -------------------------------------------------------------------
  // a. Two sources, both succeed
  // -------------------------------------------------------------------
  it('two sources both succeeding produces a completed run with real DB rows for every stage', async () => {
    await createSource('src-a', 'Source A');
    await createSource('src-b', 'Source B');

    const a = makeConnector('src-a', { raw: [job({ id: 'a-1', title: 'Backend Engineer' })] });
    const b = makeConnector('src-b', { raw: [job({ id: 'b-1', title: 'Frontend Engineer' })] });
    registerConnectors({ 'src-a': a.connector, 'src-b': b.connector });

    const result = await runSearch(tenantId, userId, {
      keywords: ['engineer'],
      mode: 'local',
    });

    expect(result.status).toBe('completed');
    expect(result.listingsRetrieved).toBe(2);
    expect(result.listingsNew).toBe(2);

    const run = await db.searchRun.findUniqueOrThrow({ where: { id: result.searchRunId } });
    expect(run.status).toBe('completed');

    const listings = await db.jobListing.findMany({});
    expect(listings.length).toBe(2);

    const assessments = await db.opportunityAssessment.findMany({
      where: { searchRunId: result.searchRunId },
    });
    expect(assessments.length).toBe(2);

    for (const assessment of assessments) {
      const gateEvals = await db.gateEvaluation.findMany({ where: { assessmentId: assessment.id } });
      expect(gateEvals.length).toBe(7);

      const scores = await db.factorScore.findMany({ where: { assessmentId: assessment.id } });
      expect(scores.length).toBe(8);
    }
  });

  // -------------------------------------------------------------------
  // b. BUG-1 REGRESSION: first source throws, second succeeds
  // -------------------------------------------------------------------
  it('BUG-1 REGRESSION: a failed source is never lost and a later succeeding source is never overwritten in the coverage log', async () => {
    await createSource('src-a', 'Source A');
    await createSource('src-b', 'Source B');

    const a = makeConnector('src-a', { error: new Error('source A is down') });
    const b = makeConnector('src-b', {
      raw: [job({ id: 'b-1' }), job({ id: 'b-2' }), job({ id: 'b-3' })],
    });
    registerConnectors({ 'src-a': a.connector, 'src-b': b.connector });

    const result = await runSearch(tenantId, userId, {
      keywords: ['engineer'],
      mode: 'local',
    });

    expect(result.status).toBe('completed');

    const log = await db.coverageLog.findUniqueOrThrow({
      where: { searchRunId: result.searchRunId },
    });
    const blindSpots = (log.blindSpots as { spots: string[] }).spots;
    const sourcesSearched = (log.sourcesSearched as {
      sources: Array<{ key: string; displayName: string; itemsReturned: number }>;
    }).sources;

    // The failed source must appear by name as a blind spot. Under the old
    // buggy code (patching allCoverageResults[allCoverageResults.length-1]
    // when the array was still empty), this source's failure silently
    // vanished — allCoverageResults stayed length 0 and nothing about
    // Source A was ever recorded.
    expect(blindSpots.some((s) => s.includes('Source A'))).toBe(true);

    // The successful source's real data must survive intact — not
    // overwritten by another source's failure info.
    const sourceB = sourcesSearched.find((s) => s.key === 'src-b');
    expect(sourceB).toBeDefined();
    expect(sourceB!.itemsReturned).toBe(3);
    expect(log.listingsRetrieved).toBe(3);

    const listings = await db.jobListing.findMany({});
    expect(listings.length).toBe(3);
  });

  // -------------------------------------------------------------------
  // c. BUG-2 REGRESSION: tenant already at quota
  // -------------------------------------------------------------------
  it('BUG-2 REGRESSION: a tenant already at their results_per_refresh quota gets zero processing and no usage increment', async () => {
    await seedFreePlan(2);
    await db.usageCounter.create({
      data: {
        tenantId,
        metric: 'results_per_refresh',
        periodStart: currentMonthStart(),
        value: 2, // already at the limit of 2
      },
    });

    await createSource('src-a', 'Source A');
    const a = makeConnector('src-a', { raw: [job({ id: 'a-1' })] });
    registerConnectors({ 'src-a': a.connector });

    const result = await runSearch(tenantId, userId, {
      keywords: ['engineer'],
      mode: 'local',
    });

    // The pipeline must report the block clearly and process nothing.
    expect(result.status).toBe('quota_exceeded');
    expect(result.listingsRetrieved).toBe(0);
    expect(result.listingsNew).toBe(0);

    const run = await db.searchRun.findUniqueOrThrow({ where: { id: result.searchRunId } });
    expect(run.status).toBe('quota_exceeded');

    // No source was ever queried.
    expect(a.searchFn).not.toHaveBeenCalled();

    // Nothing was processed.
    expect(await db.jobListing.count()).toBe(0);
    expect(await db.opportunityAssessment.count()).toBe(0);

    // Usage was NOT incremented further — still exactly the pre-seeded value.
    const counter = await db.usageCounter.findUniqueOrThrow({
      where: {
        tenantId_metric_periodStart: {
          tenantId,
          metric: 'results_per_refresh',
          periodStart: currentMonthStart(),
        },
      },
    });
    expect(counter.value).toBe(2);
  });

  // -------------------------------------------------------------------
  // d. Gate-blocked listing still gets exactly 8 FactorScore rows
  // -------------------------------------------------------------------
  it('a listing that fails the location gate is still scored on all 8 dimensions', async () => {
    await createSource('src-a', 'Source A');
    const a = makeConnector('src-a', {
      raw: [
        job({
          id: 'remote-1',
          title: 'Remote Engineer',
          location: 'Remote',
          description: 'This is a fully remote position, work from anywhere.',
        }),
      ],
    });
    registerConnectors({ 'src-a': a.connector });

    // User only accepts onsite roles — this listing is remote, so the
    // location gate must FAIL, not 'unknown'.
    await db.eligibilityDeclaration.create({
      data: {
        tenantId,
        userId,
        type: 'locationLimit',
        value: encodeLocationLimit({ allowedArrangements: ['onsite'], allowedCountries: [] }),
        declaredAt: new Date(),
      },
    });

    const result = await runSearch(tenantId, userId, {
      keywords: ['engineer'],
      mode: 'local',
    });

    expect(result.status).toBe('completed');

    const assessment = await db.opportunityAssessment.findFirstOrThrow({
      where: { searchRunId: result.searchRunId },
    });
    expect(assessment.overallGateStatus).toBe('blocked');

    const gateEvals = await db.gateEvaluation.findMany({ where: { assessmentId: assessment.id } });
    const locationEval = gateEvals.find((g) => g.gateRuleKey === 'location');
    expect(locationEval?.result).toBe('fail');
    expect(gateEvals.length).toBe(7);

    // CRITICAL: gate failure never stops scoring — all 8 dimensions still run.
    const scores = await db.factorScore.findMany({ where: { assessmentId: assessment.id } });
    expect(scores.length).toBe(8);
  });

  // -------------------------------------------------------------------
  // e. Every source fails
  // -------------------------------------------------------------------
  it('a run where every source throws still completes with a full blind-spot coverage log, not a stuck run', async () => {
    await createSource('src-a', 'Source A');
    await createSource('src-b', 'Source B');

    const a = makeConnector('src-a', { error: new Error('A is down') });
    const b = makeConnector('src-b', { error: new Error('B is down') });
    registerConnectors({ 'src-a': a.connector, 'src-b': b.connector });

    const result = await runSearch(tenantId, userId, {
      keywords: ['engineer'],
      mode: 'local',
    });

    // Never left stuck at 'running'.
    expect(result.status).not.toBe('running');
    expect(result.status).toBe('completed');
    expect(result.listingsRetrieved).toBe(0);

    const logs = await db.coverageLog.findMany({ where: { searchRunId: result.searchRunId } });
    expect(logs.length).toBe(1);

    const log = logs[0];
    expect(log.listingsRetrieved).toBe(0);

    const blindSpots = (log.blindSpots as { spots: string[] }).spots;
    expect(blindSpots.some((s) => s.includes('Source A'))).toBe(true);
    expect(blindSpots.some((s) => s.includes('Source B'))).toBe(true);

    const sourcesSearched = (log.sourcesSearched as { sources: unknown[] }).sources;
    expect(sourcesSearched.length).toBe(0);
  });

  // -------------------------------------------------------------------
  // f. Saturation rule (>80% duplicates)
  // -------------------------------------------------------------------
  it('saturationReached becomes true from real duplicate JobListing dedupe, not an abstract assertion', async () => {
    // This pipeline queries each enabled source at most once per run (no
    // internal multi-round loop per source), so the >80%-duplicate rule is
    // proven across TWO sources within one run: whichever source is
    // processed second collides on 9 of its 10 dedupeKeys with the first,
    // crossing the 80% threshold — this is order-independent, since
    // whichever of the two sources runs second is the one that sees the
    // duplicates.
    await createSource('src-a', 'Source A');
    await createSource('src-b', 'Source B');

    const shared = Array.from({ length: 9 }, (_, i) =>
      job({ id: `shared-${i}`, title: `Shared Role ${i}`, company_name: `SharedCo ${i}`, location: 'Remote' })
    );

    const aItems = [
      ...shared,
      job({ id: 'a-unique', title: 'A Unique Role', company_name: 'A Unique Co', location: 'Remote' }),
    ];
    const bItems = [
      // Same company/title/location as `shared` above -> identical dedupeKey.
      ...shared.map((s) => ({ ...s, id: `b-${s.id}` })),
      job({ id: 'b-unique', title: 'B Unique Role', company_name: 'B Unique Co', location: 'Remote' }),
    ];

    const a = makeConnector('src-a', { raw: aItems });
    const b = makeConnector('src-b', { raw: bItems });
    registerConnectors({ 'src-a': a.connector, 'src-b': b.connector });

    const result = await runSearch(tenantId, userId, {
      keywords: ['engineer'],
      mode: 'local',
    });

    expect(result.status).toBe('completed');
    expect(result.saturationReached).toBe(true);

    // 10 distinct dedupeKeys from source A + 1 new one unique to source B =
    // 11 real JobListing rows. The 9 shared items from source B never reach
    // upsertListing because they were already seen this run.
    const listingCount = await db.jobListing.count();
    expect(listingCount).toBe(11);
  });

  // -------------------------------------------------------------------
  // g. markDisappeared — 2 CONSECUTIVE misses close a listing, 1 miss doesn't
  // -------------------------------------------------------------------
  it('markDisappeared closes a listing only after 2 CONSECUTIVE misses, not after 1', async () => {
    await createSource('src-a', 'Source A');
    const { connector, searchFn } = makeConnector('src-a', {});
    registerConnectors({ 'src-a': connector });

    const savedSearch = await db.savedSearch.create({
      data: {
        tenantId,
        userId,
        name: 'Persistent Search',
        mode: 'local',
        criteria: { keywords: ['engineer'] },
        refreshCadence: 'weekly',
      },
    });

    const persistentPayload = job({
      id: 'persistent-1',
      title: 'Persistent Role',
      company_name: 'Persistent Co',
      location: 'Remote',
    });

    // Run 1: present. Run 2: present. Run 3: absent. Run 4: absent.
    searchFn.mockResolvedValueOnce({
      raw: [persistentPayload],
      meta: baseMeta(1),
    });
    searchFn.mockResolvedValueOnce({
      raw: [persistentPayload],
      meta: baseMeta(1),
    });
    searchFn.mockResolvedValueOnce({
      raw: [],
      meta: baseMeta(0),
    });
    searchFn.mockResolvedValueOnce({
      raw: [],
      meta: baseMeta(0),
    });

    const run1 = await runSearch(tenantId, userId, {
      keywords: ['engineer'],
      mode: 'local',
      savedSearchId: savedSearch.id,
    });
    const run2 = await runSearch(tenantId, userId, {
      keywords: ['engineer'],
      mode: 'local',
      savedSearchId: savedSearch.id,
    });
    const run3 = await runSearch(tenantId, userId, {
      keywords: ['engineer'],
      mode: 'local',
      savedSearchId: savedSearch.id,
    });

    // Same dedupeKey every run (present in 1 & 2, absent in 3) -> exactly
    // one JobListing row exists throughout.
    let listing = await db.jobListing.findFirstOrThrow();
    // Only 1 miss so far (run3) — must NOT be closed yet.
    expect(listing.closedAt).toBeNull();
    void run1;
    void run2;
    void run3;

    const run4 = await runSearch(tenantId, userId, {
      keywords: ['engineer'],
      mode: 'local',
      savedSearchId: savedSearch.id,
    });
    void run4;

    listing = await db.jobListing.findUniqueOrThrow({ where: { id: listing.id } });
    // 2 CONSECUTIVE misses (run3 and run4) — must now be closed.
    expect(listing.closedAt).not.toBeNull();
  });
});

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
