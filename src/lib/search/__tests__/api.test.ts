/**
 * Route-level tests for the 5 API routes this task owns. Every test calls
 * the real exported route handler (GET/POST) with a real Request object and
 * reads the real Response — not a hand-built "response shape" object.
 *
 * requireTenant() is mocked at the module boundary (the one legitimate way
 * to control identity in a route test, since it depends on a real NextAuth
 * session) so tests can choose which tenant is "logged in", or simulate no
 * session at all. Everything downstream of that — DB reads, Zod validation,
 * status codes — runs for real.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { db } from '@/lib/db';
import { ListingsResponseSchema, ListingResponseSchema } from '@/lib/contracts/listings';
import { AssessmentResponseSchema } from '@/lib/contracts/assessment';
import { SearchResponseSchema, SavedSearchResponseSchema } from '@/lib/contracts/search';
import type { FetchMeta } from '@/lib/connectors/types';

vi.mock('@/lib/tenant', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/tenant')>();
  return { ...actual, requireTenant: vi.fn() };
});
import { requireTenant, UnauthorizedError } from '@/lib/tenant';

vi.mock('@/lib/connectors/registry', () => ({ getConnector: vi.fn() }));
import { getConnector } from '@/lib/connectors/registry';

import { GET as listingsGET } from '@/app/api/listings/route';
import { GET as listingByIdGET } from '@/app/api/listings/[id]/route';
import { GET as assessmentGET } from '@/app/api/assessment/[id]/route';
import { POST as searchRunPOST } from '@/app/api/search/run/route';
import { POST as savedSearchPOST } from '@/app/api/search/saved/route';

const GATE_KEYS = [
  'work_authorization',
  'license',
  'language',
  'location',
  'salary_floor',
  'employment_type',
  'seniority',
];

describe('API routes', () => {
  let tenantId: string;
  let userId: string;

  beforeEach(async () => {
    vi.mocked(requireTenant).mockReset();
    vi.mocked(getConnector).mockReset();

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

    await db.plan.create({
      data: {
        key: 'free',
        displayName: 'Scan',
        features: { resultsPerRefresh: 1000, savedSearches: 100 },
      },
    });
  });

  // -------------------------------------------------------------------
  // Identity resolution: all 5 routes must reject an unauthenticated caller
  // -------------------------------------------------------------------
  describe('identity resolution — unauthenticated requests are rejected on every route', () => {
    beforeEach(() => {
      vi.mocked(requireTenant).mockRejectedValue(new UnauthorizedError());
    });

    it('POST /api/search/run returns 401', async () => {
      const req = new Request('http://localhost/api/search/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'local', criteria: { keywords: ['engineer'] } }),
      });
      const res = await searchRunPOST(req);
      expect(res.status).toBe(401);
    });

    it('POST /api/search/saved returns 401', async () => {
      const req = new Request('http://localhost/api/search/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Test',
          mode: 'local',
          criteria: { keywords: ['engineer'] },
          refreshCadence: 'weekly',
        }),
      });
      const res = await savedSearchPOST(req);
      expect(res.status).toBe(401);
    });

    it('GET /api/listings returns 401', async () => {
      const req = new Request('http://localhost/api/listings');
      const res = await listingsGET(req);
      expect(res.status).toBe(401);
    });

    it('GET /api/listings/[id] returns 401', async () => {
      const req = new Request('http://localhost/api/listings/some-id');
      const res = await listingByIdGET(req, { params: Promise.resolve({ id: 'some-id' }) });
      expect(res.status).toBe(401);
    });

    it('GET /api/assessment/[id] returns 401', async () => {
      const req = new Request('http://localhost/api/assessment/some-id');
      const res = await assessmentGET(req, { params: Promise.resolve({ id: 'some-id' }) });
      expect(res.status).toBe(401);
    });
  });

  // -------------------------------------------------------------------
  // GET /api/listings
  // -------------------------------------------------------------------
  describe('GET /api/listings', () => {
    beforeEach(() => {
      vi.mocked(requireTenant).mockResolvedValue({ tenantId, userId });
    });

    it('returns paginated results matching ListingsResponseSchema', async () => {
      const source = await db.source.create({
        data: { key: 'src-a', displayName: 'Source A', authBasis: 'public-api', enabled: true },
      });
      const savedSearch = await db.savedSearch.create({
        data: {
          tenantId,
          userId,
          name: 'Test',
          mode: 'local',
          criteria: { keywords: ['test'] },
          refreshCadence: 'weekly',
        },
      });
      const searchRun = await db.searchRun.create({
        data: { tenantId, savedSearchId: savedSearch.id, startedAt: new Date(), status: 'completed' },
      });

      for (let i = 0; i < 5; i++) {
        const listing = await db.jobListing.create({
          data: {
            dedupeKey: `job-${i}`,
            canonicalSourceId: source.id,
            title: `Job ${i}`,
            companyName: `Company ${i}`,
            locationText: 'San Francisco',
            countryCode: 'US',
            lastSeenAt: new Date(),
          },
        });
        await db.opportunityAssessment.create({
          data: {
            tenantId,
            userId,
            jobListingId: listing.id,
            searchRunId: searchRun.id,
            overallGateStatus: 'eligible',
          },
        });
      }

      const req = new Request('http://localhost/api/listings?page=1&pageSize=2');
      const res = await listingsGET(req);
      expect(res.status).toBe(200);

      const body = await res.json();
      const parsed = ListingsResponseSchema.safeParse(body);
      expect(parsed.success).toBe(true);
      expect(body.items.length).toBe(2);
      expect(body.total).toBe(5);
      expect(body.page).toBe(1);
      expect(body.pageSize).toBe(2);
    });
  });

  // -------------------------------------------------------------------
  // GET /api/listings/[id]
  // -------------------------------------------------------------------
  describe('GET /api/listings/[id]', () => {
    beforeEach(() => {
      vi.mocked(requireTenant).mockResolvedValue({ tenantId, userId });
    });

    it('returns full detail matching ListingResponseSchema', async () => {
      const source = await db.source.create({
        data: { key: 'src-a', displayName: 'Source A', authBasis: 'public-api', enabled: true },
      });
      const listing = await db.jobListing.create({
        data: {
          dedupeKey: 'job-detail',
          canonicalSourceId: source.id,
          title: 'Detail Job',
          companyName: 'Detail Co',
          descriptionText: 'A great role.',
          applyUrl: 'https://example.com/apply',
          lastSeenAt: new Date(),
        },
      });
      const savedSearch = await db.savedSearch.create({
        data: {
          tenantId,
          userId,
          name: 'Test',
          mode: 'local',
          criteria: { keywords: ['test'] },
          refreshCadence: 'weekly',
        },
      });
      const searchRun = await db.searchRun.create({
        data: { tenantId, savedSearchId: savedSearch.id, startedAt: new Date(), status: 'completed' },
      });
      await db.opportunityAssessment.create({
        data: {
          tenantId,
          userId,
          jobListingId: listing.id,
          searchRunId: searchRun.id,
          overallGateStatus: 'eligible',
        },
      });

      const req = new Request(`http://localhost/api/listings/${listing.id}`);
      const res = await listingByIdGET(req, { params: Promise.resolve({ id: listing.id }) });
      expect(res.status).toBe(200);

      const body = await res.json();
      const parsed = ListingResponseSchema.safeParse(body);
      expect(parsed.success).toBe(true);
      expect(body.id).toBe(listing.id);
      expect(body.descriptionText).toBe('A great role.');
    });

    it('returns 403 when the caller has no assessment for that listing (different tenant)', async () => {
      const source = await db.source.create({
        data: { key: 'src-a', displayName: 'Source A', authBasis: 'public-api', enabled: true },
      });
      const otherTenant = await db.tenant.create({ data: { name: 'Other Tenant' } });
      const otherUser = await db.user.create({
        data: { tenantId: otherTenant.id, email: 'other@example.com', name: 'Other User' },
      });
      const listing = await db.jobListing.create({
        data: {
          dedupeKey: 'job-other-tenant',
          canonicalSourceId: source.id,
          title: 'Other Tenant Job',
          companyName: 'Other Co',
          lastSeenAt: new Date(),
        },
      });
      const savedSearch = await db.savedSearch.create({
        data: {
          tenantId: otherTenant.id,
          userId: otherUser.id,
          name: 'Other',
          mode: 'local',
          criteria: { keywords: ['test'] },
          refreshCadence: 'weekly',
        },
      });
      const searchRun = await db.searchRun.create({
        data: {
          tenantId: otherTenant.id,
          savedSearchId: savedSearch.id,
          startedAt: new Date(),
          status: 'completed',
        },
      });
      await db.opportunityAssessment.create({
        data: {
          tenantId: otherTenant.id,
          userId: otherUser.id,
          jobListingId: listing.id,
          searchRunId: searchRun.id,
          overallGateStatus: 'eligible',
        },
      });

      const req = new Request(`http://localhost/api/listings/${listing.id}`);
      const res = await listingByIdGET(req, { params: Promise.resolve({ id: listing.id }) });
      expect(res.status).toBe(403);
    });
  });

  // -------------------------------------------------------------------
  // GET /api/assessment/[id]
  // -------------------------------------------------------------------
  describe('GET /api/assessment/[id]', () => {
    beforeEach(() => {
      vi.mocked(requireTenant).mockResolvedValue({ tenantId, userId });
    });

    it('returns nested gateEvaluations and factorScores matching AssessmentResponseSchema', async () => {
      const source = await db.source.create({
        data: { key: 'src-a', displayName: 'Source A', authBasis: 'public-api', enabled: true },
      });
      const listing = await db.jobListing.create({
        data: {
          dedupeKey: 'job-assessment',
          canonicalSourceId: source.id,
          title: 'Assessment Job',
          companyName: 'Assessment Co',
          lastSeenAt: new Date(),
        },
      });
      const savedSearch = await db.savedSearch.create({
        data: {
          tenantId,
          userId,
          name: 'Test',
          mode: 'local',
          criteria: { keywords: ['test'] },
          refreshCadence: 'weekly',
        },
      });
      const searchRun = await db.searchRun.create({
        data: { tenantId, savedSearchId: savedSearch.id, startedAt: new Date(), status: 'completed' },
      });
      const assessment = await db.opportunityAssessment.create({
        data: {
          tenantId,
          userId,
          jobListingId: listing.id,
          searchRunId: searchRun.id,
          overallGateStatus: 'eligible',
        },
      });
      await db.gateEvaluation.create({
        data: {
          assessmentId: assessment.id,
          gateRuleKey: 'work_authorization',
          result: 'pass',
          reason: 'Authorized',
          evidenceRefs: [],
        },
      });
      await db.factorScore.create({
        data: {
          assessmentId: assessment.id,
          dimension: 'skills_overlap',
          value: 75,
          confidence: 'high',
          basis: 'parsed',
          explanation: 'Good match',
        },
      });

      const req = new Request(`http://localhost/api/assessment/${assessment.id}`);
      const res = await assessmentGET(req, { params: Promise.resolve({ id: assessment.id }) });
      expect(res.status).toBe(200);

      const body = await res.json();
      const parsed = AssessmentResponseSchema.safeParse(body);
      expect(parsed.success).toBe(true);
      expect(body.gateEvaluations.length).toBe(1);
      expect(body.factorScores.length).toBe(1);
    });

    it("returns 403 for another tenant's assessment", async () => {
      const source = await db.source.create({
        data: { key: 'src-a', displayName: 'Source A', authBasis: 'public-api', enabled: true },
      });
      const otherTenant = await db.tenant.create({ data: { name: 'Other Tenant' } });
      const otherUser = await db.user.create({
        data: { tenantId: otherTenant.id, email: 'other2@example.com', name: 'Other User 2' },
      });
      const listing = await db.jobListing.create({
        data: {
          dedupeKey: 'job-other-assessment',
          canonicalSourceId: source.id,
          title: 'Other Assessment Job',
          companyName: 'Other Co',
          lastSeenAt: new Date(),
        },
      });
      const savedSearch = await db.savedSearch.create({
        data: {
          tenantId: otherTenant.id,
          userId: otherUser.id,
          name: 'Other',
          mode: 'local',
          criteria: { keywords: ['test'] },
          refreshCadence: 'weekly',
        },
      });
      const searchRun = await db.searchRun.create({
        data: {
          tenantId: otherTenant.id,
          savedSearchId: savedSearch.id,
          startedAt: new Date(),
          status: 'completed',
        },
      });
      const assessment = await db.opportunityAssessment.create({
        data: {
          tenantId: otherTenant.id,
          userId: otherUser.id,
          jobListingId: listing.id,
          searchRunId: searchRun.id,
          overallGateStatus: 'eligible',
        },
      });

      const req = new Request(`http://localhost/api/assessment/${assessment.id}`);
      const res = await assessmentGET(req, { params: Promise.resolve({ id: assessment.id }) });
      expect(res.status).toBe(403);
    });
  });

  // -------------------------------------------------------------------
  // POST /api/search/run — full round trip through the real pipeline
  // -------------------------------------------------------------------
  describe('POST /api/search/run', () => {
    beforeEach(() => {
      vi.mocked(requireTenant).mockResolvedValue({ tenantId, userId });
    });

    it('runs the real pipeline end-to-end and returns a schema-valid response', async () => {
      await db.source.create({
        data: { key: 'src-a', displayName: 'Source A', authBasis: 'public-api', enabled: true },
      });

      const meta: FetchMeta = {
        queriesIssued: 1,
        itemsReturned: 1,
        rateLimited: false,
        truncated: false,
        fetchedAt: new Date().toISOString(),
        blindSpots: [],
      };
      vi.mocked(getConnector).mockImplementation(
        () =>
          ({
            key: 'src-a',
            authBasis: 'public-api',
            search: vi.fn(async () => ({
              raw: [
                {
                  id: 'x-1',
                  title: 'Engineer',
                  company_name: 'Acme',
                  location: 'Remote',
                  description: 'Great role.',
                },
              ],
              meta,
            })),
            toRawListing: (item: unknown) => {
              const i = item as Record<string, unknown>;
              return { externalId: i.id as string, payload: i };
            },
          }) as never
      );

      const req = new Request('http://localhost/api/search/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'local', criteria: { keywords: ['engineer'] } }),
      });
      const res = await searchRunPOST(req);
      expect(res.status).toBe(200);

      const body = await res.json();
      const parsed = SearchResponseSchema.safeParse(body);
      expect(parsed.success).toBe(true);
      expect(body.status).toBe('completed');
      expect(body.listingsRetrieved).toBe(1);
    });

    it('returns 429 when the tenant is already at their results_per_refresh quota', async () => {
      await db.plan.update({
        where: { key: 'free' },
        data: { features: { resultsPerRefresh: 1, savedSearches: 100 } },
      });
      const now = new Date();
      await db.usageCounter.create({
        data: {
          tenantId,
          metric: 'results_per_refresh',
          periodStart: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
          value: 1,
        },
      });
      await db.source.create({
        data: { key: 'src-a', displayName: 'Source A', authBasis: 'public-api', enabled: true },
      });
      vi.mocked(getConnector).mockImplementation(() => {
        throw new Error('should never be called when quota is exceeded');
      });

      const req = new Request('http://localhost/api/search/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'local', criteria: { keywords: ['engineer'] } }),
      });
      const res = await searchRunPOST(req);
      expect(res.status).toBe(429);

      const body = await res.json();
      expect(body.status).toBe('quota_exceeded');
    });
  });

  // -------------------------------------------------------------------
  // POST /api/search/saved
  // -------------------------------------------------------------------
  describe('POST /api/search/saved', () => {
    beforeEach(() => {
      vi.mocked(requireTenant).mockResolvedValue({ tenantId, userId });
    });

    it('creates a saved search via the real route and returns a schema-valid response', async () => {
      const req = new Request('http://localhost/api/search/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'My Search',
          mode: 'local',
          criteria: { keywords: ['engineer'] },
          refreshCadence: 'weekly',
        }),
      });
      const res = await savedSearchPOST(req);
      expect(res.status).toBe(200);

      const body = await res.json();
      const parsed = SavedSearchResponseSchema.safeParse(body);
      expect(parsed.success).toBe(true);
      expect(body.name).toBe('My Search');

      const stored = await db.savedSearch.findUniqueOrThrow({ where: { id: body.id } });
      expect(stored.tenantId).toBe(tenantId);
    });
  });
});
