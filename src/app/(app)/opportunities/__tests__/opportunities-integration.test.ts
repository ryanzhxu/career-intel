/**
 * Integration tests for the T-45 opportunities list + detail surface.
 *
 * These call the real API route handlers this page's client components
 * fetch from (GET /api/listings, GET /api/listings/[id],
 * GET /api/assessment/[id]), the real findAssessmentId lookup this task
 * owns, the real scoring pipeline (scoreAll/persistScores) to produce a
 * genuine 8-row assessment including a naturally-occurring basis:'absent'
 * row, and the real ConfidenceBadge/trust components via server-side
 * rendering — nothing here hand-simulates a response shape.
 *
 * requireTenant() is mocked at the module boundary, same as
 * src/lib/search/__tests__/api.test.ts, since it depends on a real NextAuth
 * session; everything downstream (DB reads, Zod validation, status codes,
 * component rendering) runs for real.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { db } from '@/lib/db';
import { ListingsResponseSchema, ListingResponseSchema } from '@/lib/contracts/listings';
import { AssessmentResponseSchema } from '@/lib/contracts/assessment';
import { scoreAll, persistScores } from '@/lib/scoring';
import type { DimensionInput } from '@/lib/scoring/dimensions/types';
import { findAssessmentId } from '@/lib/opportunity-assessment-lookup';
import { ConfidenceBadge } from '@/components/trust';

vi.mock('@/lib/tenant', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/tenant')>();
  return { ...actual, requireTenant: vi.fn() };
});
import { requireTenant } from '@/lib/tenant';

import { GET as listingsGET } from '@/app/api/listings/route';
import { GET as listingByIdGET } from '@/app/api/listings/[id]/route';
import { GET as assessmentGET } from '@/app/api/assessment/[id]/route';

import { GATE_RESULT_LABEL, evidenceRefCount } from '../[id]/opportunity-detail-client';

describe('opportunities list + detail — real data, real routes, real components', () => {
  let tenantId: string;
  let userId: string;
  let sourceId: string;
  let savedSearchId: string;

  beforeEach(async () => {
    await db.gateEvaluation.deleteMany({});
    await db.factorScore.deleteMany({});
    await db.opportunityAssessment.deleteMany({});
    await db.compensationRecord.deleteMany({});
    await db.listingSourceLink.deleteMany({});
    await db.jobListing.deleteMany({});
    await db.searchRun.deleteMany({});
    await db.savedSearch.deleteMany({});
    await db.gateRule.deleteMany({});
    await db.subscription.deleteMany({});
    await db.user.deleteMany({});
    await db.source.deleteMany({});
    await db.tenant.deleteMany({});

    vi.mocked(requireTenant).mockReset();

    const tenant = await db.tenant.create({ data: { name: 'Test Tenant' } });
    tenantId = tenant.id;
    const user = await db.user.create({ data: { tenantId, email: 'detail@example.com' } });
    userId = user.id;
    const source = await db.source.create({
      data: { key: `src-${crypto.randomUUID()}`, displayName: 'Source', authBasis: 'public-api', enabled: true },
    });
    sourceId = source.id;
    const savedSearch = await db.savedSearch.create({
      data: { tenantId, userId, name: 'Test', mode: 'local', criteria: {}, refreshCadence: 'weekly' },
    });
    savedSearchId = savedSearch.id;

    vi.mocked(requireTenant).mockResolvedValue({ tenantId, userId });
  });

  it('GET /api/listings genuinely reflects total/page/pageSize across pages, and countryCode narrows results', async () => {
    const searchRun = await db.searchRun.create({
      data: { tenantId, savedSearchId, startedAt: new Date(), status: 'completed' },
    });

    for (let i = 0; i < 25; i++) {
      const listing = await db.jobListing.create({
        data: {
          dedupeKey: `job-${i}`,
          canonicalSourceId: sourceId,
          title: `Job ${i}`,
          companyName: `Company ${i}`,
          countryCode: i < 3 ? 'FR' : 'US',
          lastSeenAt: new Date(),
        },
      });
      await db.opportunityAssessment.create({
        data: { tenantId, userId, jobListingId: listing.id, searchRunId: searchRun.id, overallGateStatus: 'eligible' },
      });
    }

    const page1 = ListingsResponseSchema.parse(
      await (await listingsGET(new Request('http://localhost/api/listings?page=1&pageSize=20'))).json()
    );
    expect(page1.items.length).toBe(20);
    expect(page1.total).toBe(25);
    expect(page1.page).toBe(1);
    expect(page1.pageSize).toBe(20);

    const page2 = ListingsResponseSchema.parse(
      await (await listingsGET(new Request('http://localhost/api/listings?page=2&pageSize=20'))).json()
    );
    expect(page2.items.length).toBe(5);
    expect(page2.total).toBe(25);
    expect(page2.page).toBe(2);

    const filtered = ListingsResponseSchema.parse(
      await (await listingsGET(new Request('http://localhost/api/listings?countryCode=FR&page=1&pageSize=20'))).json()
    );
    expect(filtered.total).toBe(3);
    expect(filtered.items.every((item) => item.countryCode === 'FR')).toBe(true);
  });

  it('findAssessmentId returns null for a searchRunId mismatch while the listing detail route still authorizes access — the real trigger for the "no assessment available" empty state', async () => {
    const searchRunA = await db.searchRun.create({
      data: { tenantId, savedSearchId, startedAt: new Date(), status: 'completed' },
    });
    const searchRunB = await db.searchRun.create({
      data: { tenantId, savedSearchId, startedAt: new Date(), status: 'completed' },
    });

    const listing = await db.jobListing.create({
      data: {
        dedupeKey: 'job-no-assessment-for-run',
        canonicalSourceId: sourceId,
        title: 'Job With Assessment Under A Different Run',
        companyName: 'Acme',
        lastSeenAt: new Date(),
      },
    });
    await db.opportunityAssessment.create({
      data: { tenantId, userId, jobListingId: listing.id, searchRunId: searchRunA.id, overallGateStatus: 'eligible' },
    });

    // This is exactly what opportunities/[id]/page.tsx does: resolve
    // assessmentId scoped to the searchRunId from the URL.
    const assessmentIdForWrongRun = await findAssessmentId(tenantId, listing.id, searchRunB.id);
    expect(assessmentIdForWrongRun).toBeNull();

    // The listing itself must still load — opportunity-detail-client.tsx
    // fetches GET /api/listings/[id] unconditionally, and this route only
    // checks that *some* assessment exists for (tenant, listing), not that
    // one exists for this specific search run.
    const res = await listingByIdGET(
      new Request(`http://localhost/api/listings/${listing.id}`),
      { params: Promise.resolve({ id: listing.id }) }
    );
    expect(res.status).toBe(200);
    const body = ListingResponseSchema.parse(await res.json());
    expect(body.id).toBe(listing.id);

    // A listing genuinely never assessed for this tenant: findAssessmentId
    // is null AND the listing route itself denies access (403) — a real,
    // distinct failure mode that opportunity-detail-client.tsx surfaces as
    // a load error rather than the assessment-specific empty state, since
    // there is nothing to show at all.
    const neverAssessed = await db.jobListing.create({
      data: {
        dedupeKey: 'job-never-assessed',
        canonicalSourceId: sourceId,
        title: 'Never Assessed',
        companyName: 'Acme',
        lastSeenAt: new Date(),
      },
    });
    expect(await findAssessmentId(tenantId, neverAssessed.id)).toBeNull();
    const deniedRes = await listingByIdGET(
      new Request(`http://localhost/api/listings/${neverAssessed.id}`),
      { params: Promise.resolve({ id: neverAssessed.id }) }
    );
    expect(deniedRes.status).toBe(403);
  });

  it('a real assessment scored by the real pipeline has exactly 8 factorScores including a naturally-absent one, and the detail page\'s own exported label/count helpers read it correctly', async () => {
    await db.gateRule.create({
      data: {
        key: 'work_authorization',
        label: 'WORK AUTHORIZATION',
        appliesTo: 'jobListing',
        evaluatorKey: 'work_authorization',
        description: 'Gate rule',
      },
    });
    await db.gateRule.create({
      data: {
        key: 'salary_floor',
        label: 'SALARY FLOOR',
        appliesTo: 'jobListing',
        evaluatorKey: 'salary_floor',
        description: 'Gate rule',
      },
    });

    const searchRun = await db.searchRun.create({
      data: { tenantId, savedSearchId, startedAt: new Date(), status: 'completed' },
    });
    const jobListing = await db.jobListing.create({
      data: {
        dedupeKey: 'job-full-assessment',
        canonicalSourceId: sourceId,
        title: 'Senior Engineer',
        companyName: 'Acme Corp',
        // Deliberately set so scoreRecency (which only needs postedAt, no
        // declarations) returns a real declared/parsed row — giving this
        // fixture both a genuinely non-absent row and a genuinely absent
        // one (compensation_fit, from the empty declarations/records below)
        // without hand-building either.
        postedAt: new Date(),
        lastSeenAt: new Date(),
      },
    });
    const assessment = await db.opportunityAssessment.create({
      data: {
        tenantId,
        userId,
        jobListingId: jobListing.id,
        searchRunId: searchRun.id,
        overallGateStatus: 'needs-review',
      },
    });

    // Same minimal input as src/lib/scoring/__tests__/persistScores.test.ts:
    // no declarations and no compensation records on the listing. This is
    // exactly the input that makes the real scoreCompensationFit dimension
    // return basis: 'absent' — not a hand-built fixture standing in for it.
    const input: DimensionInput = {
      listing: { ...jobListing, compensationRecords: [] },
      declarations: [],
      evidence: [],
    };
    const scores = scoreAll(input);
    expect(scores).toHaveLength(8);
    const absentRows = scores.filter((s) => s.basis === 'absent');
    expect(absentRows.length).toBeGreaterThan(0);
    const compensationRow = scores.find((s) => s.dimension === 'compensation_fit')!;
    expect(compensationRow.basis).toBe('absent');
    await persistScores(db, assessment.id, scores);

    await db.gateEvaluation.create({
      data: {
        assessmentId: assessment.id,
        gateRuleKey: 'work_authorization',
        result: 'pass',
        reason: 'Sponsorship confirmed in the listing.',
        evidenceRefs: ['ev-1', 'ev-2'],
      },
    });
    await db.gateEvaluation.create({
      data: {
        assessmentId: assessment.id,
        gateRuleKey: 'salary_floor',
        result: 'unknown',
        reason: 'No declared salary floor to compare against.',
        // Real gate evaluators (src/lib/gates/evaluators/*) always set
        // evidenceRefs to string[], empty when there is nothing to cite —
        // matching that shape here rather than testing a null the real
        // pipeline never actually produces.
        evidenceRefs: [],
      },
    });

    const res = await assessmentGET(
      new Request(`http://localhost/api/assessment/${assessment.id}`),
      { params: Promise.resolve({ id: assessment.id }) }
    );
    expect(res.status).toBe(200);
    const body = AssessmentResponseSchema.parse(await res.json());

    // Exactly 8, not "up to 8" — asserted against the real persisted +
    // refetched row count, matching scoreAll's own "always exactly 8" rule.
    expect(body.factorScores).toHaveLength(8);
    const absentRowInResponse = body.factorScores.find((s) => s.dimension === 'compensation_fit')!;
    expect(absentRowInResponse.basis).toBe('absent');

    expect(body.gateEvaluations).toHaveLength(2);
    const unknownGate = body.gateEvaluations.find((g) => g.gateRuleKey === 'salary_floor')!;
    // The exact requirement: 'unknown' must read as "needs review", not
    // softened to pass or hardened to fail. This calls the real exported
    // constant from opportunity-detail-client.tsx, not a re-typed copy.
    expect(GATE_RESULT_LABEL[unknownGate.result]).toBe('Needs review');
    expect(GATE_RESULT_LABEL['pass']).toBe('Pass');
    expect(GATE_RESULT_LABEL['fail']).toBe('Fail');

    const passGate = body.gateEvaluations.find((g) => g.gateRuleKey === 'work_authorization')!;
    // Real evidenceRefCount() call against the real (opaque) evidenceRefs
    // value returned by the real route — never rendered as EvidenceChip.
    expect(evidenceRefCount(passGate.evidenceRefs)).toBe(2);
    expect(evidenceRefCount(unknownGate.evidenceRefs)).toBe(0);

    // No compensation figure invented anywhere outside the literal
    // explanation string the real scorer produced.
    expect(absentRowInResponse.explanation).toContain('does not disclose compensation');
    expect(Object.keys(body)).not.toContain('compensation');

    // The real ConfidenceBadge component, server-rendered with the exact
    // props opportunity-detail-client.tsx passes it. basis:'absent' must
    // render "Not stated" and must NOT render any confidence-level label —
    // the branch is exercised for real, not special-cased around.
    const absentMarkup = renderToStaticMarkup(
      ConfidenceBadge({ level: absentRowInResponse.confidence, basis: absentRowInResponse.basis })
    );
    expect(absentMarkup).toContain('Not stated');
    expect(absentMarkup).not.toContain('confidence');

    const declaredRow = body.factorScores.find((s) => s.basis !== 'absent')!;
    const declaredMarkup = renderToStaticMarkup(
      ConfidenceBadge({ level: declaredRow.confidence, basis: declaredRow.basis })
    );
    expect(declaredMarkup).not.toContain('Not stated');
    expect(declaredMarkup.toLowerCase()).toContain('confidence');
  });

  it('masks title/companyName server-side (not just in the UI) for an exceptional match on a free plan, and does not mask on a paid plan', async () => {
    await db.plan.upsert({
      where: { key: 'free' },
      update: {},
      create: { key: 'free', displayName: 'Scan', features: {} },
    });
    await db.plan.upsert({
      where: { key: 'focus' },
      update: {},
      create: { key: 'focus', displayName: 'Focus', features: {} },
    });

    const paidTenant = await db.tenant.create({ data: { name: 'Paid Tenant' } });
    const paidUser = await db.user.create({ data: { tenantId: paidTenant.id, email: 'paid@example.com' } });
    await db.subscription.create({
      data: { tenantId: paidTenant.id, planKey: 'focus', term: 'month', status: 'active' },
    });
    const paidSavedSearch = await db.savedSearch.create({
      data: { tenantId: paidTenant.id, userId: paidUser.id, name: 'Paid', mode: 'local', criteria: {}, refreshCadence: 'weekly' },
    });

    const listing = await db.jobListing.create({
      data: {
        dedupeKey: 'job-exceptional-match',
        canonicalSourceId: sourceId,
        title: 'Staff Engineer',
        companyName: 'Acme Corp',
        lastSeenAt: new Date(),
      },
    });

    // An "exceptional match" per the real rule (src/lib/matching/teaser.ts):
    // overallGateStatus 'eligible' plus at least 4 high-confidence FactorScore
    // rows. One assessment per tenant on the same real listing.
    async function createExceptionalAssessment(forTenantId: string, forUserId: string, searchRunId: string) {
      const assessment = await db.opportunityAssessment.create({
        data: { tenantId: forTenantId, userId: forUserId, jobListingId: listing.id, searchRunId, overallGateStatus: 'eligible' },
      });
      for (let i = 0; i < 4; i++) {
        await db.factorScore.create({
          data: { assessmentId: assessment.id, dimension: `dimension_${i}`, value: 1, confidence: 'high', basis: 'declared' },
        });
      }
      return assessment;
    }

    const freeSearchRun = await db.searchRun.create({
      data: { tenantId, savedSearchId, startedAt: new Date(), status: 'completed' },
    });
    await createExceptionalAssessment(tenantId, userId, freeSearchRun.id);

    const paidSearchRun = await db.searchRun.create({
      data: { tenantId: paidTenant.id, savedSearchId: paidSavedSearch.id, startedAt: new Date(), status: 'completed' },
    });
    await createExceptionalAssessment(paidTenant.id, paidUser.id, paidSearchRun.id);

    // Free tenant (no Subscription row -> getEntitlements falls back to
    // 'free' -> seeTopMatchesUnblurred: false): both routes must mask.
    vi.mocked(requireTenant).mockResolvedValue({ tenantId, userId });

    const freeListRes = ListingsResponseSchema.parse(
      await (await listingsGET(new Request('http://localhost/api/listings?page=1&pageSize=20'))).json()
    );
    const freeItem = freeListRes.items.find((item) => item.id === listing.id)!;
    expect(freeItem.masked).toBe(true);
    expect(freeItem.title).not.toBe('Staff Engineer');
    expect(freeItem.companyName).not.toBe('Acme Corp');
    // The real title/company must not be present anywhere in the raw JSON —
    // this is the assertion that would have caught a CSS-only-blur mistake.
    expect(JSON.stringify(freeListRes)).not.toContain('Staff Engineer');
    expect(JSON.stringify(freeListRes)).not.toContain('Acme Corp');

    const freeDetailRes = ListingResponseSchema.parse(
      await (
        await listingByIdGET(
          new Request(`http://localhost/api/listings/${listing.id}`),
          { params: Promise.resolve({ id: listing.id }) }
        )
      ).json()
    );
    expect(freeDetailRes.masked).toBe(true);
    expect(freeDetailRes.title).not.toBe('Staff Engineer');
    expect(freeDetailRes.companyName).not.toBe('Acme Corp');
    expect(freeDetailRes.descriptionText).toBeNull();

    // Paid tenant, same real listing: fully unmasked on both routes.
    vi.mocked(requireTenant).mockResolvedValue({ tenantId: paidTenant.id, userId: paidUser.id });

    const paidListRes = ListingsResponseSchema.parse(
      await (await listingsGET(new Request('http://localhost/api/listings?page=1&pageSize=20'))).json()
    );
    const paidItem = paidListRes.items.find((item) => item.id === listing.id)!;
    expect(paidItem.masked).toBe(false);
    expect(paidItem.title).toBe('Staff Engineer');
    expect(paidItem.companyName).toBe('Acme Corp');

    const paidDetailRes = ListingResponseSchema.parse(
      await (
        await listingByIdGET(
          new Request(`http://localhost/api/listings/${listing.id}`),
          { params: Promise.resolve({ id: listing.id }) }
        )
      ).json()
    );
    expect(paidDetailRes.masked).toBe(false);
    expect(paidDetailRes.title).toBe('Staff Engineer');
  });
});
