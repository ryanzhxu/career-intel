// This test file gets its own isolated SQLite database (see
// vitest.globalSetup.ts / vitest.setup.ts) — no seed data, so every fixture
// row used below is created here.
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import { findAssessmentId } from '../opportunity-assessment-lookup';

describe('findAssessmentId', () => {
  let tenantId: string;
  let otherTenantId: string;
  let userId: string;
  let jobListingId: string;
  let searchRunAId: string;
  let searchRunBId: string;

  beforeEach(async () => {
    const tenant = await db.tenant.create({ data: { name: 'Test Tenant' } });
    tenantId = tenant.id;
    const otherTenant = await db.tenant.create({ data: { name: 'Other Tenant' } });
    otherTenantId = otherTenant.id;

    const user = await db.user.create({
      data: { tenantId, email: `user-${crypto.randomUUID()}@example.com` },
    });
    userId = user.id;

    const source = await db.source.create({
      data: { key: `source-${crypto.randomUUID()}`, displayName: 'Test Source', authBasis: 'public-api' },
    });

    const jobListing = await db.jobListing.create({
      data: {
        dedupeKey: `dedupe-${crypto.randomUUID()}`,
        canonicalSourceId: source.id,
        title: 'Software Engineer',
        companyName: 'Acme Corp',
        lastSeenAt: new Date(),
      },
    });
    jobListingId = jobListing.id;

    const savedSearch = await db.savedSearch.create({
      data: { tenantId, userId, name: 'Test Search', mode: 'local', criteria: {}, refreshCadence: 'weekly' },
    });

    const searchRunA = await db.searchRun.create({
      data: { tenantId, savedSearchId: savedSearch.id, startedAt: new Date(), status: 'completed' },
    });
    searchRunAId = searchRunA.id;

    const searchRunB = await db.searchRun.create({
      data: { tenantId, savedSearchId: savedSearch.id, startedAt: new Date(), status: 'completed' },
    });
    searchRunBId = searchRunB.id;
  });

  it('returns null when the tenant has no assessment for that listing at all', async () => {
    const result = await findAssessmentId(tenantId, jobListingId);
    expect(result).toBeNull();
  });

  it('finds the assessment when one exists for the (tenant, listing) pair', async () => {
    const assessment = await db.opportunityAssessment.create({
      data: {
        tenantId,
        userId,
        jobListingId,
        searchRunId: searchRunAId,
        overallGateStatus: 'eligible',
      },
    });

    const result = await findAssessmentId(tenantId, jobListingId);
    expect(result).toBe(assessment.id);
  });

  it('narrows to the given searchRunId when provided, and returns null when no assessment matches that specific run', async () => {
    // An assessment exists for search run A, but not for search run B — this
    // is the real scenario the opportunity detail page hits when a URL's
    // searchRunId doesn't line up with the assessment actually on record
    // (e.g. a listing re-surfaced under a different run since it was scored).
    await db.opportunityAssessment.create({
      data: {
        tenantId,
        userId,
        jobListingId,
        searchRunId: searchRunAId,
        overallGateStatus: 'eligible',
      },
    });

    const matched = await findAssessmentId(tenantId, jobListingId, searchRunAId);
    expect(matched).not.toBeNull();

    const unmatched = await findAssessmentId(tenantId, jobListingId, searchRunBId);
    expect(unmatched).toBeNull();
  });

  it('returns the most recently created assessment when no searchRunId is given and multiple exist', async () => {
    await db.opportunityAssessment.create({
      data: {
        tenantId,
        userId,
        jobListingId,
        searchRunId: searchRunAId,
        overallGateStatus: 'needs-review',
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
    });
    const newer = await db.opportunityAssessment.create({
      data: {
        tenantId,
        userId,
        jobListingId,
        searchRunId: searchRunBId,
        overallGateStatus: 'eligible',
        createdAt: new Date('2026-02-01T00:00:00Z'),
      },
    });

    const result = await findAssessmentId(tenantId, jobListingId);
    expect(result).toBe(newer.id);
  });

  it('is scoped by tenantId — never returns another tenant\'s assessment for the same listing', async () => {
    const otherUser = await db.user.create({
      data: { tenantId: otherTenantId, email: `other-${crypto.randomUUID()}@example.com` },
    });
    const otherSavedSearch = await db.savedSearch.create({
      data: {
        tenantId: otherTenantId,
        userId: otherUser.id,
        name: 'Other Search',
        mode: 'local',
        criteria: {},
        refreshCadence: 'weekly',
      },
    });
    const otherSearchRun = await db.searchRun.create({
      data: { tenantId: otherTenantId, savedSearchId: otherSavedSearch.id, startedAt: new Date(), status: 'completed' },
    });
    await db.opportunityAssessment.create({
      data: {
        tenantId: otherTenantId,
        userId: otherUser.id,
        jobListingId,
        searchRunId: otherSearchRun.id,
        overallGateStatus: 'eligible',
      },
    });

    const result = await findAssessmentId(tenantId, jobListingId);
    expect(result).toBeNull();
  });
});
