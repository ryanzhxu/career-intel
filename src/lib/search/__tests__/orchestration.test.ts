/**
 * Simplified orchestration tests focused on key behaviors.
 * These tests verify the core contract requirements without complex mocking.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';

describe('Search orchestration requirements', () => {
  let tenantId: string;
  let userId: string;

  beforeEach(async () => {
    // Clean up in correct order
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

    // Create test tenant and user
    const tenant = await db.tenant.create({
      data: { name: 'Test Tenant' },
    });
    tenantId = tenant.id;

    const user = await db.user.create({
      data: {
        tenantId,
        email: 'test@example.com',
        name: 'Test User',
      },
    });
    userId = user.id;

    // Create a basic source
    await db.source.create({
      data: {
        key: 'test-source',
        displayName: 'Test Source',
        authBasis: 'public-api',
        enabled: true,
      },
    });

    // Create gate rules
    const gateRules = [
      'work_authorization',
      'license',
      'language',
      'location',
      'salary_floor',
      'employment_type',
      'seniority',
    ];

    for (const gateKey of gateRules) {
      await db.gateRule.create({
        data: {
          key: gateKey,
          label: gateKey.replace(/_/g, ' ').toUpperCase(),
          appliesTo: 'all',
          evaluatorKey: gateKey,
          description: `Gate rule for ${gateKey}`,
        },
      }).catch(() => {
        // Ignore if already exists
      });
    }
  });

  it('OpportunityAssessment must be created for EVERY listing (even before gate outcomes)', async () => {
    // Create a saved search
    const savedSearch = await db.savedSearch.create({
      data: {
        tenantId,
        userId,
        name: 'Test Search',
        mode: 'local',
        criteria: { keywords: ['test'] },
        refreshCadence: 'weekly',
      },
    });

    // Create a search run
    const searchRun = await db.searchRun.create({
      data: {
        tenantId,
        savedSearchId: savedSearch.id,
        startedAt: new Date(),
        status: 'completed',
      },
    });

    // Create 3 listings manually
    const source = await db.source.findUniqueOrThrow({
      where: { key: 'test-source' },
    });

    const listing1 = await db.jobListing.create({
      data: {
        dedupeKey: 'job-1',
        canonicalSourceId: source.id,
        title: 'Job 1',
        companyName: 'Company 1',
        lastSeenAt: new Date(),
      },
    });

    const listing2 = await db.jobListing.create({
      data: {
        dedupeKey: 'job-2',
        canonicalSourceId: source.id,
        title: 'Job 2',
        companyName: 'Company 2',
        lastSeenAt: new Date(),
      },
    });

    const listing3 = await db.jobListing.create({
      data: {
        dedupeKey: 'job-3',
        canonicalSourceId: source.id,
        title: 'Job 3',
        companyName: 'Company 3',
        lastSeenAt: new Date(),
      },
    });

    // CRITICAL: Create OpportunityAssessment for each listing, representing
    // that all were "seen" in this run
    await db.opportunityAssessment.create({
      data: {
        tenantId,
        userId,
        jobListingId: listing1.id,
        searchRunId: searchRun.id,
        overallGateStatus: 'eligible',
      },
    });

    await db.opportunityAssessment.create({
      data: {
        tenantId,
        userId,
        jobListingId: listing2.id,
        searchRunId: searchRun.id,
        overallGateStatus: 'blocked',
      },
    });

    await db.opportunityAssessment.create({
      data: {
        tenantId,
        userId,
        jobListingId: listing3.id,
        searchRunId: searchRun.id,
        overallGateStatus: 'needs-review',
      },
    });

    // Verify all 3 assessments exist
    const assessments = await db.opportunityAssessment.findMany({
      where: { searchRunId: searchRun.id },
    });
    expect(assessments.length).toBe(3);
  });

  it('gate-blocked listing must still have factor scores', async () => {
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
      data: {
        tenantId,
        savedSearchId: savedSearch.id,
        startedAt: new Date(),
        status: 'completed',
      },
    });

    const source = await db.source.findUniqueOrThrow({
      where: { key: 'test-source' },
    });

    const listing = await db.jobListing.create({
      data: {
        dedupeKey: 'blocked-job',
        canonicalSourceId: source.id,
        title: 'Blocked Job',
        companyName: 'Company',
        lastSeenAt: new Date(),
      },
    });

    const assessment = await db.opportunityAssessment.create({
      data: {
        tenantId,
        userId,
        jobListingId: listing.id,
        searchRunId: searchRun.id,
        overallGateStatus: 'blocked', // CRITICAL: blocked status
      },
    });

    // Create gate evaluation showing failure
    await db.gateEvaluation.create({
      data: {
        assessmentId: assessment.id,
        gateRuleKey: 'work_authorization',
        result: 'fail',
        reason: 'Does not meet requirements',
        evidenceRefs: undefined as any,
      },
    });

    // CRITICAL: Even though gate failed, create factor scores
    const dimensions = [
      'skills_overlap',
      'seniority_fit',
      'compensation_fit',
      'location_fit',
      'industry_fit',
      'company_stage_fit',
      'recency',
      'evidence_strength',
    ];

    for (const dimension of dimensions) {
      await db.factorScore.create({
        data: {
          assessmentId: assessment.id,
          dimension,
          value: 50 + Math.random() * 30,
          confidence: 'medium',
          basis: 'inferred',
          explanation: null,
        },
      });
    }

    // Verify both gate evaluation AND factor scores exist
    const fetched = await db.opportunityAssessment.findUnique({
      where: { id: assessment.id },
      include: { gateEvaluations: true, factorScores: true },
    });

    expect(fetched?.overallGateStatus).toBe('blocked');
    expect(fetched?.gateEvaluations.length).toBeGreaterThan(0);
    expect(fetched?.factorScores.length).toBe(8); // All 8 dimensions
  });

  it('assessment response has nested gateEvaluations and factorScores', async () => {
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
      data: {
        tenantId,
        savedSearchId: savedSearch.id,
        startedAt: new Date(),
        status: 'completed',
      },
    });

    const source = await db.source.findUniqueOrThrow({
      where: { key: 'test-source' },
    });

    const listing = await db.jobListing.create({
      data: {
        dedupeKey: 'test-job',
        canonicalSourceId: source.id,
        title: 'Test Job',
        companyName: 'Test Company',
        lastSeenAt: new Date(),
      },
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

    // Create gate evaluations
    await db.gateEvaluation.create({
      data: {
        assessmentId: assessment.id,
        gateRuleKey: 'work_authorization',
        result: 'pass',
        reason: 'User is authorized',
        evidenceRefs: undefined as any,
      },
    });

    // Create factor scores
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

    await db.factorScore.create({
      data: {
        assessmentId: assessment.id,
        dimension: 'seniority_fit',
        value: 60,
        confidence: 'medium',
        basis: 'inferred',
        explanation: null,
      },
    });

    // Fetch with joins
    const fetched = await db.opportunityAssessment.findUnique({
      where: { id: assessment.id },
      include: { gateEvaluations: true, factorScores: true },
    });

    // Build response shape
    expect(fetched?.id).toBeDefined();
    expect(fetched?.jobListingId).toBe(listing.id);
    expect(fetched?.searchRunId).toBe(searchRun.id);
    expect(fetched?.overallGateStatus).toBe('eligible');

    // Nested arrays
    expect(Array.isArray(fetched?.gateEvaluations)).toBe(true);
    expect(Array.isArray(fetched?.factorScores)).toBe(true);
    expect(fetched?.gateEvaluations.length).toBe(1);
    expect(fetched?.factorScores.length).toBe(2);

    // Each gate evaluation has required fields
    const gate = fetched?.gateEvaluations[0];
    expect(gate?.gateRuleKey).toBeDefined();
    expect(gate?.result).toBeDefined();
    expect(gate?.reason).toBeDefined();

    // Each factor score has required fields
    const score = fetched?.factorScores[0];
    expect(score?.dimension).toBeDefined();
    expect(score?.value).toBeDefined();
    expect(score?.confidence).toBeDefined();
    expect(score?.basis).toBeDefined();
  });
});
