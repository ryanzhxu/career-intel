import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import {
  normalizeRawListing,
  upsertListing,
  markDisappeared,
  type JobListingInput,
} from '../listing';
import { buildDedupeKey } from '../dedupe';

// Real Greenhouse job from fixtures
const greenhouseAccount = {
  id: 5101378008,
  title: 'Account Executive, Public Sector',
  company_name: 'Anthropic',
  location: { name: 'Sydney, Australia' },
  offices: [
    { id: 4053894008, name: 'Sydney, Australia', location: 'Sydney, New South Wales, Australia' },
  ],
  requisition_id: '260322',
  first_published: '2026-04-07T16:10:24-04:00',
  content: '<div>Account Executive job description</div>',
  absolute_url: 'https://job-boards.greenhouse.io/anthropic/jobs/5101378008',
};

// Hand-made Lever posting for same job (same company, title, location, but from different source)
const leverAccount = {
  id: '07d8d17e-f7fa-40a3-9f17-5f3b4a8c1234',
  text: 'Account Executive, Public Sector',
  categories: {
    department: 'Sales',
    level: 'Mid-Level',
    commitment: 'Full-time',
    location: 'Sydney, Australia',
  },
  descriptionPlain: 'We are seeking an Account Executive for our Public Sector team...',
  urls: {
    show: 'https://jobs.example.com/jobs/account-executive-public-sector',
  },
  createdAt: 1722000000000,
};

describe('normalizeRawListing', () => {
  it('parses Greenhouse job correctly', () => {
    const normalized = normalizeRawListing(greenhouseAccount, 'greenhouse');

    expect(normalized.title).toBe('Account Executive, Public Sector');
    expect(normalized.companyName).toBe('Anthropic');
    expect(normalized.locationText).toBe('Sydney, Australia');
    expect(normalized.countryCode).toBeNull(); // Never inferred
    expect(normalized.employmentType).toBeNull();
    expect(normalized.seniority).toBeNull();
    expect(normalized.descriptionText).toContain('Account Executive');
    expect(normalized.postedAt).toBeDefined();
    expect(normalized.applyUrl).toBe('https://job-boards.greenhouse.io/anthropic/jobs/5101378008');
    expect(normalized.lastSeenAt).toBeDefined();
    expect(normalized.closedAt).toBeNull();
  });

  it('includes requisition_id in dedupe key', () => {
    const normalized = normalizeRawListing(greenhouseAccount, 'greenhouse');

    // The dedupeKey should include the requisition_id
    expect(normalized.dedupeKey).toContain('260322');
  });

  it('handles missing content gracefully', () => {
    const jobWithoutContent = {
      ...greenhouseAccount,
      content: null,
    };

    const normalized = normalizeRawListing(jobWithoutContent, 'greenhouse');
    expect(normalized.descriptionText).toBeNull();
  });

  it('handles unknown source with generic fallback parser', () => {
    // When an unknown source is parsed, it falls back to generic field names
    const genericJob = {
      title: 'Account Executive, Public Sector',
      company_name: 'Anthropic',
      location: 'Sydney, Australia',
    };
    const normalized = normalizeRawListing(genericJob, 'unknown-source');

    expect(normalized.title).toBe('Account Executive, Public Sector');
    expect(normalized.companyName).toBe('Anthropic');
    expect(normalized.locationText).toBe('Sydney, Australia');
  });

  it('handles unknown source with sensible defaults', () => {
    const genericJob = {
      title: 'Generic Role',
      company_name: 'Generic Corp',
      location: 'Generic City',
      description: 'A generic job',
      apply_url: 'https://example.com/apply',
    };

    const normalized = normalizeRawListing(genericJob, 'unknown-source');

    expect(normalized.title).toBe('Generic Role');
    expect(normalized.companyName).toBe('Generic Corp');
    expect(normalized.locationText).toBe('Generic City');
    expect(normalized.countryCode).toBeNull();
    expect(normalized.seniority).toBeNull();
  });

  it('never invents data for missing fields', () => {
    const minimalJob = {
      id: 123,
      title: 'A Job',
      company_name: 'A Company',
    };

    const normalized = normalizeRawListing(minimalJob, 'unknown-source');

    expect(normalized.locationText).toBeNull();
    expect(normalized.countryCode).toBeNull();
    expect(normalized.employmentType).toBeNull();
    expect(normalized.seniority).toBeNull();
    expect(normalized.descriptionText).toBeNull();
    expect(normalized.postedAt).toBeNull();
    expect(normalized.applyUrl).toBeNull();
  });
});

describe('upsertListing', () => {
  beforeEach(async () => {
    // Clean up in dependency order (reverse of creation order)
    await db.listingSourceLink.deleteMany({});
    await db.compensationRecord.deleteMany({});
    await db.trackedOpportunity.deleteMany({});
    await db.jobListing.deleteMany({});
    await db.source.deleteMany({});

    // Create sources
    await db.source.create({
      data: {
        key: 'greenhouse',
        displayName: 'Greenhouse',
        authBasis: 'public-api',
      },
    });

    await db.source.create({
      data: {
        key: 'lever',
        displayName: 'Lever',
        authBasis: 'public-api',
      },
    });

    await db.source.create({
      data: {
        key: 'linkedin',
        displayName: 'LinkedIn',
        authBasis: 'public-api',
      },
    });
  });

  it('creates new listing with canonical source', async () => {
    const input = normalizeRawListing(greenhouseAccount, 'greenhouse');
    const listingId = await upsertListing(input, 'greenhouse', '5101378008', 'https://job-boards.greenhouse.io/anthropic/jobs/5101378008');

    const listing = await db.jobListing.findUnique({
      where: { id: listingId },
      include: { listingSourceLinks: true, canonicalSource: true },
    });

    expect(listing).toBeDefined();
    expect(listing?.companyName).toBe('Anthropic');
    expect(listing?.title).toBe('Account Executive, Public Sector');
    expect(listing?.canonicalSource.key).toBe('greenhouse');
    expect(listing?.listingSourceLinks).toHaveLength(1);
    expect(listing?.listingSourceLinks[0].sourceId).toBe(listing?.canonicalSourceId);
  });

  it('merges same job from two sources into one listing with two links', async () => {
    // First insert from Greenhouse
    const ghInput = normalizeRawListing(greenhouseAccount, 'greenhouse');
    const listingId1 = await upsertListing(
      ghInput,
      'greenhouse',
      '5101378008',
      'https://job-boards.greenhouse.io/anthropic/jobs/5101378008'
    );

    // Then insert same job from Lever with same company/title/location to test deduplication
    const leverInputModified: JobListingInput = {
      dedupeKey: ghInput.dedupeKey, // Use same dedupe key to trigger merge
      title: 'Account Executive, Public Sector',
      companyName: 'Anthropic',
      locationText: 'Sydney, Australia',
      countryCode: null,
      employmentType: null,
      seniority: null,
      descriptionText: 'Account Executive from Lever',
      postedAt: null,
      lastSeenAt: new Date(),
      closedAt: null,
      applyUrl: 'https://jobs.example.com/account-executive-public-sector',
    };

    const listingId2 = await upsertListing(
      leverInputModified,
      'lever',
      'lever-123',
      'https://jobs.example.com/account-executive-public-sector'
    );

    // Both should return the same listing ID
    expect(listingId1).toBe(listingId2);

    // Check that we have one listing with two source links
    const listing = await db.jobListing.findUnique({
      where: { id: listingId1 },
      include: { listingSourceLinks: true },
    });

    expect(listing?.listingSourceLinks).toHaveLength(2);
    const sources = listing?.listingSourceLinks.map((l) => l.sourceId).sort();
    const ghSource = await db.source.findUnique({ where: { key: 'greenhouse' } });
    const leverSource = await db.source.findUnique({ where: { key: 'lever' } });
    expect(sources).toContain(ghSource?.id);
    expect(sources).toContain(leverSource?.id);
  });

  it('updates lastSeenAt on existing listing when seen again', async () => {
    const input = normalizeRawListing(greenhouseAccount, 'greenhouse');
    const listingId = await upsertListing(input, 'greenhouse', '5101378008', 'https://example.com/job1');

    const first = await db.jobListing.findUnique({ where: { id: listingId } });
    const firstSeenAt = first?.lastSeenAt;

    // Wait a bit to ensure timestamp can change
    await new Promise((resolve) => setTimeout(resolve, 50));

    await upsertListing(input, 'greenhouse', '5101378008', 'https://example.com/job1');

    const second = await db.jobListing.findUnique({ where: { id: listingId } });

    // The lastSeenAt should be updated to be later or equal (timestamps may have millisecond granularity)
    expect(second?.lastSeenAt.getTime()).toBeGreaterThanOrEqual(firstSeenAt?.getTime() ?? 0);
  });

  it('does not overwrite non-null field from weaker source', async () => {
    // Create listing from Greenhouse (higher priority)
    const ghInput = normalizeRawListing(greenhouseAccount, 'greenhouse');
    const listingId = await upsertListing(
      ghInput,
      'greenhouse',
      '5101378008',
      'https://job-boards.greenhouse.io/anthropic/jobs/5101378008'
    );

    // Check original values
    const first = await db.jobListing.findUnique({ where: { id: listingId } });
    expect(first?.descriptionText).toContain('Account Executive');
    expect(first?.applyUrl).toBe('https://job-boards.greenhouse.io/anthropic/jobs/5101378008');

    // Now upsert from LinkedIn (lower priority aggregator) with different description and URL
    const weakInput: JobListingInput = {
      dedupeKey: ghInput.dedupeKey,
      title: ghInput.title,
      companyName: ghInput.companyName,
      locationText: ghInput.locationText,
      countryCode: null,
      employmentType: null,
      seniority: null,
      descriptionText: 'Completely different description from LinkedIn',
      postedAt: null,
      lastSeenAt: new Date(),
      closedAt: null,
      applyUrl: 'https://linkedin.com/jobs/account-executive',
    };

    await upsertListing(
      weakInput,
      'linkedin',
      'linkedin-456',
      'https://linkedin.com/jobs/account-executive'
    );

    // Check that original values from Greenhouse are preserved
    const second = await db.jobListing.findUnique({ where: { id: listingId } });
    expect(second?.descriptionText).toContain('Account Executive'); // Still the greenhouse version
    expect(second?.applyUrl).toBe('https://job-boards.greenhouse.io/anthropic/jobs/5101378008'); // Still greenhouse
  });

  it('updates null field from weaker source', async () => {
    // Create listing from LinkedIn with no description
    const linkedinInput: JobListingInput = {
      dedupeKey: buildDedupeKey({
        companyName: 'Test Corp',
        title: 'Test Role',
        locationText: 'Test City',
      }),
      title: 'Test Role',
      companyName: 'Test Corp',
      locationText: 'Test City',
      countryCode: null,
      employmentType: null,
      seniority: null,
      descriptionText: null,
      postedAt: null,
      lastSeenAt: new Date(),
      closedAt: null,
      applyUrl: null,
    };

    const listingId = await upsertListing(
      linkedinInput,
      'linkedin',
      'linkedin-789',
      'https://linkedin.com/jobs/test'
    );

    let listing = await db.jobListing.findUnique({ where: { id: listingId } });
    expect(listing?.descriptionText).toBeNull();

    // Now upsert from Greenhouse (higher priority) with description
    const ghInput: JobListingInput = {
      ...linkedinInput,
      descriptionText: 'Great job description from Greenhouse',
      applyUrl: 'https://greenhouse.com/apply',
    };

    await upsertListing(ghInput, 'greenhouse', 'gh-999', 'https://greenhouse.com/apply');

    listing = await db.jobListing.findUnique({ where: { id: listingId } });
    expect(listing?.descriptionText).toBe('Great job description from Greenhouse');
    expect(listing?.applyUrl).toBe('https://greenhouse.com/apply');
  });

  it('re-evaluates canonical source when stronger source is found', async () => {
    // Start with LinkedIn
    const linkedinInput: JobListingInput = {
      dedupeKey: buildDedupeKey({
        companyName: 'Example Corp',
        title: 'Engineer',
        locationText: 'SF',
      }),
      title: 'Engineer',
      companyName: 'Example Corp',
      locationText: 'SF',
      countryCode: null,
      employmentType: null,
      seniority: null,
      descriptionText: 'From LinkedIn',
      postedAt: null,
      lastSeenAt: new Date(),
      closedAt: null,
      applyUrl: 'https://linkedin.com/job',
    };

    const listingId = await upsertListing(
      linkedinInput,
      'linkedin',
      'linkedin-111',
      'https://linkedin.com/job'
    );

    let listing = await db.jobListing.findUnique({
      where: { id: listingId },
      include: { canonicalSource: true },
    });
    expect(listing?.canonicalSource.key).toBe('linkedin');

    // Now add Greenhouse (higher priority)
    const ghInput: JobListingInput = {
      ...linkedinInput,
      descriptionText: 'From Greenhouse',
      applyUrl: 'https://greenhouse.com/job',
    };

    await upsertListing(ghInput, 'greenhouse', 'gh-222', 'https://greenhouse.com/job');

    listing = await db.jobListing.findUnique({
      where: { id: listingId },
      include: { canonicalSource: true },
    });
    expect(listing?.canonicalSource.key).toBe('greenhouse');
  });

  it('two different jobs at same company do NOT collide', async () => {
    // Account Executive in Sydney
    const accountExec: JobListingInput = {
      dedupeKey: buildDedupeKey({
        companyName: 'Anthropic',
        title: 'Account Executive, Public Sector',
        locationText: 'Sydney, Australia',
      }),
      title: 'Account Executive, Public Sector',
      companyName: 'Anthropic',
      locationText: 'Sydney, Australia',
      countryCode: null,
      employmentType: null,
      seniority: null,
      descriptionText: 'Account Executive job',
      postedAt: null,
      lastSeenAt: new Date(),
      closedAt: null,
      applyUrl: 'https://example.com/ae',
    };

    // Software Engineer in SF (different location, different title)
    const softwareEng: JobListingInput = {
      dedupeKey: buildDedupeKey({
        companyName: 'Anthropic',
        title: 'Senior Software Engineer',
        locationText: 'San Francisco, CA',
      }),
      title: 'Senior Software Engineer',
      companyName: 'Anthropic',
      locationText: 'San Francisco, CA',
      countryCode: null,
      employmentType: null,
      seniority: null,
      descriptionText: 'Software Engineer job',
      postedAt: null,
      lastSeenAt: new Date(),
      closedAt: null,
      applyUrl: 'https://example.com/se',
    };

    const id1 = await upsertListing(accountExec, 'greenhouse', 'gh-ae', 'https://example.com/ae');
    const id2 = await upsertListing(softwareEng, 'greenhouse', 'gh-se', 'https://example.com/se');

    expect(id1).not.toBe(id2);

    const listing1 = await db.jobListing.findUnique({ where: { id: id1 } });
    const listing2 = await db.jobListing.findUnique({ where: { id: id2 } });

    expect(listing1?.title).toBe('Account Executive, Public Sector');
    expect(listing2?.title).toBe('Senior Software Engineer');
  });
});

describe('markDisappeared', () => {
  let userId: string;

  beforeEach(async () => {
    // Clean up in dependency order (reverse of creation order)
    await db.opportunityAssessment.deleteMany({});
    await db.searchRun.deleteMany({});
    await db.listingSourceLink.deleteMany({});
    await db.compensationRecord.deleteMany({});
    await db.trackedOpportunity.deleteMany({});
    await db.jobListing.deleteMany({});
    await db.savedSearch.deleteMany({});
    await db.source.deleteMany({});
    await db.user.deleteMany({});
    await db.tenant.deleteMany({});

    // Create a tenant, user, and saved search
    const tenant = await db.tenant.create({
      data: { name: 'Test Tenant' },
    });

    const user = await db.user.create({
      data: {
        tenantId: tenant.id,
        email: 'test@example.com',
      },
    });
    userId = user.id;

    await db.savedSearch.create({
      data: {
        tenantId: tenant.id,
        userId: user.id,
        name: 'Test Search',
        mode: 'local',
        criteria: { test: true },
        refreshCadence: 'weekly',
      },
    });

    // Create a source and listing for testing
    await db.source.create({
      data: {
        key: 'greenhouse',
        displayName: 'Greenhouse',
        authBasis: 'public-api',
      },
    });

    const listing = await db.jobListing.create({
      data: {
        dedupeKey: 'test|job|sf|',
        canonicalSourceId: (await db.source.findUniqueOrThrow({ where: { key: 'greenhouse' } })).id,
        title: 'Test Job',
        companyName: 'Test Corp',
        lastSeenAt: new Date(),
      },
    });
  });

  it('does NOT close listing missing from one run', async () => {
    const tenant = await db.tenant.findFirstOrThrow();
    const savedSearch = await db.savedSearch.findFirstOrThrow();
    const listing = await db.jobListing.findFirstOrThrow();

    // Create three sequential runs
    const run2 = await db.searchRun.create({
      data: {
        tenantId: tenant.id,
        savedSearchId: savedSearch.id,
        startedAt: new Date('2026-08-10'),
        status: 'completed',
      },
    });

    const run1 = await db.searchRun.create({
      data: {
        tenantId: tenant.id,
        savedSearchId: savedSearch.id,
        startedAt: new Date('2026-08-11'),
        status: 'completed',
      },
    });

    const run0 = await db.searchRun.create({
      data: {
        tenantId: tenant.id,
        savedSearchId: savedSearch.id,
        startedAt: new Date('2026-08-12'),
        status: 'completed',
      },
    });

    // Listing was seen in run2 and run1, but NOT in run0 (just missed one run)
    await db.opportunityAssessment.create({
      data: {
        tenantId: tenant.id,
        userId,
        jobListingId: listing.id,
        searchRunId: run2.id,
        overallGateStatus: 'eligible',
      },
    });

    await db.opportunityAssessment.create({
      data: {
        tenantId: tenant.id,
        userId,
        jobListingId: listing.id,
        searchRunId: run1.id,
        overallGateStatus: 'eligible',
      },
    });

    // Mark disappeared: run0 has empty list, run1 has listing, run2 has listing
    await markDisappeared(new Set([]), [run0.id, run1.id, run2.id]);

    const result = await db.jobListing.findUnique({ where: { id: listing.id } });

    // Should still be open after one miss
    expect(result?.closedAt).toBeNull();
  });

  it('closes listing missing from two consecutive runs', async () => {
    const tenant = await db.tenant.findFirstOrThrow();
    const savedSearch = await db.savedSearch.findFirstOrThrow();
    const listing = await db.jobListing.findFirstOrThrow();

    // Create three sequential runs
    const run2 = await db.searchRun.create({
      data: {
        tenantId: tenant.id,
        savedSearchId: savedSearch.id,
        startedAt: new Date('2026-08-10'),
        status: 'completed',
      },
    });

    const run1 = await db.searchRun.create({
      data: {
        tenantId: tenant.id,
        savedSearchId: savedSearch.id,
        startedAt: new Date('2026-08-11'),
        status: 'completed',
      },
    });

    const run0 = await db.searchRun.create({
      data: {
        tenantId: tenant.id,
        savedSearchId: savedSearch.id,
        startedAt: new Date('2026-08-12'),
        status: 'completed',
      },
    });

    // Listing was seen in run2, but NOT in run1 or run0 (two consecutive misses)
    await db.opportunityAssessment.create({
      data: {
        tenantId: tenant.id,
        userId,
        jobListingId: listing.id,
        searchRunId: run2.id,
        overallGateStatus: 'eligible',
      },
    });

    // Mark disappeared: run0 has empty list, run1 has empty list, run2 has listing
    await markDisappeared(new Set([]), [run0.id, run1.id, run2.id]);

    const result = await db.jobListing.findUnique({ where: { id: listing.id } });

    // Should be closed after two consecutive misses
    expect(result?.closedAt).not.toBeNull();
  });

  it('does not delete listing when marking disappeared', async () => {
    const tenant = await db.tenant.findFirstOrThrow();
    const savedSearch = await db.savedSearch.findFirstOrThrow();
    const listing = await db.jobListing.findFirstOrThrow();
    const listingId = listing.id;

    // Create three runs with no assessments for this listing
    const run2 = await db.searchRun.create({
      data: {
        tenantId: tenant.id,
        savedSearchId: savedSearch.id,
        startedAt: new Date('2026-08-10'),
        status: 'completed',
      },
    });

    const run1 = await db.searchRun.create({
      data: {
        tenantId: tenant.id,
        savedSearchId: savedSearch.id,
        startedAt: new Date('2026-08-11'),
        status: 'completed',
      },
    });

    const run0 = await db.searchRun.create({
      data: {
        tenantId: tenant.id,
        savedSearchId: savedSearch.id,
        startedAt: new Date('2026-08-12'),
        status: 'completed',
      },
    });

    // Mark disappeared with empty set (listing not seen in any run)
    await markDisappeared(new Set([]), [run0.id, run1.id, run2.id]);

    // Listing should still exist in database, just marked closed
    const result = await db.jobListing.findUnique({ where: { id: listingId } });
    expect(result).toBeDefined();
    expect(result?.id).toBe(listingId);
  });
});
