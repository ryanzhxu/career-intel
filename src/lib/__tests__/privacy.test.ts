import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { db } from '../db';
import { hasConsent, grantConsent, revokeConsent, listConsents } from '../consent';
import { exportUserData } from '../export';
import { deleteUserData } from '../delete';
import type { ConsentScope } from '../types';

// Test setup
let testTenantId: string;
let testUserId: string;

beforeAll(async () => {
  // Create a test tenant and user
  const tenant = await db.tenant.create({
    data: {
      name: 'Test Tenant',
    },
  });

  const user = await db.user.create({
    data: {
      tenantId: tenant.id,
      email: `test-${Date.now()}@example.com`,
      name: 'Test User',
    },
  });

  testTenantId = tenant.id;
  testUserId = user.id;
});

afterEach(async () => {
  // Clean up after each test - delete all user data
  if (testTenantId && testUserId) {
    try {
      await deleteUserData(testTenantId, testUserId);
    } catch {
      // Ignore errors during cleanup
    }
  }
});

describe('Consent Management', () => {
  it('should grant consent and hasConsent returns true', async () => {
    const scope: ConsentScope = 'store_profile';

    // Initially no consent
    expect(await hasConsent(testTenantId, testUserId, scope)).toBe(false);

    // Grant consent
    await grantConsent(testTenantId, testUserId, scope, 'test_request');

    // Now should have consent
    expect(await hasConsent(testTenantId, testUserId, scope)).toBe(true);
  });

  it('should revoke consent and hasConsent returns false', async () => {
    const scope: ConsentScope = 'run_searches';

    // Grant consent first
    await grantConsent(testTenantId, testUserId, scope, 'test_request');
    expect(await hasConsent(testTenantId, testUserId, scope)).toBe(true);

    // Revoke consent
    await revokeConsent(testTenantId, testUserId, scope);
    expect(await hasConsent(testTenantId, testUserId, scope)).toBe(false);

    // Verify the ConsentGrant row still exists (not deleted)
    const grant = await db.consentGrant.findFirst({
      where: {
        tenantId: testTenantId,
        userId: testUserId,
        scope,
      },
    });

    expect(grant).toBeDefined();
    expect(grant?.revokedAt).not.toBeNull();
  });

  it('should list all consents with grant and revoke history', async () => {
    const scope1: ConsentScope = 'store_profile';
    const scope2: ConsentScope = 'run_searches';

    // Grant first scope
    await grantConsent(testTenantId, testUserId, scope1, 'test_request');

    // Grant and revoke second scope
    await grantConsent(testTenantId, testUserId, scope2, 'test_request');
    await revokeConsent(testTenantId, testUserId, scope2);

    // List all consents
    const consents = await listConsents(testTenantId, testUserId);

    expect(consents.length).toBe(2);

    const scope1Consent = consents.find((c) => c.scope === scope1);
    const scope2Consent = consents.find((c) => c.scope === scope2);

    expect(scope1Consent).toBeDefined();
    expect(scope1Consent?.revokedAt).toBeNull();

    expect(scope2Consent).toBeDefined();
    expect(scope2Consent?.revokedAt).not.toBeNull();
  });

  it('should re-grant revoked consent', async () => {
    const scope: ConsentScope = 'store_tracker';

    // Grant, revoke, then grant again
    await grantConsent(testTenantId, testUserId, scope, 'test_request');
    await revokeConsent(testTenantId, testUserId, scope);
    expect(await hasConsent(testTenantId, testUserId, scope)).toBe(false);

    await grantConsent(testTenantId, testUserId, scope, 'test_request');
    expect(await hasConsent(testTenantId, testUserId, scope)).toBe(true);

    // Should still be only one ConsentGrant row
    const grants = await db.consentGrant.findMany({
      where: {
        tenantId: testTenantId,
        userId: testUserId,
        scope,
      },
    });

    expect(grants.length).toBe(1);
    expect(grants[0].revokedAt).toBeNull();
  });
});

describe('Data Export', () => {
  it('should export user data with all relevant models', async () => {
    // Create test data across multiple models
    await db.profile.create({
      data: {
        tenantId: testTenantId,
        userId: testUserId,
        headline: 'Test Headline',
        yearsExperience: 5,
      },
    });

    await db.evidenceItem.create({
      data: {
        tenantId: testTenantId,
        userId: testUserId,
        kind: 'employment',
        text: 'Test employment evidence',
      },
    });

    await db.eligibilityDeclaration.create({
      data: {
        tenantId: testTenantId,
        userId: testUserId,
        type: 'workAuth',
        value: 'authorized',
        declaredAt: new Date(),
      },
    });

    await grantConsent(testTenantId, testUserId, 'store_profile', 'test_request');

    await db.savedSearch.create({
      data: {
        tenantId: testTenantId,
        userId: testUserId,
        name: 'Test Search',
        mode: 'local',
        criteria: {},
        refreshCadence: 'weekly',
      },
    });

    await db.trackedOpportunity.create({
      data: {
        tenantId: testTenantId,
        userId: testUserId,
        jobListingId: (
          await db.jobListing.create({
            data: {
              dedupeKey: `test-key-${Date.now()}`,
              canonicalSourceId: (
                await db.source.create({
                  data: {
                    key: `test-source-${Date.now()}`,
                    displayName: 'Test Source',
                    authBasis: 'public-api',
                  },
                })
              ).id,
              title: 'Test Job',
              companyName: 'Test Company',
              lastSeenAt: new Date(),
            },
          })
        ).id,
      },
    });

    // Export the data
    const exportResult = await exportUserData(testTenantId, testUserId);

    // Verify all expected models are present in the export
    expect(exportResult.data).toBeDefined();
    expect(exportResult.data.profile).toBeDefined();
    expect(exportResult.data.evidenceItems).toBeDefined();
    expect(exportResult.data.eligibilityDeclarations).toBeDefined();
    expect(exportResult.data.consentGrants).toBeDefined();
    expect(exportResult.data.savedSearches).toBeDefined();
    expect(exportResult.data.searchRuns).toBeDefined();
    expect(exportResult.data.sourceQueries).toBeDefined();
    expect(exportResult.data.coverageLogs).toBeDefined();
    expect(exportResult.data.rawListings).toBeDefined();
    expect(exportResult.data.opportunityAssessments).toBeDefined();
    expect(exportResult.data.gateEvaluations).toBeDefined();
    expect(exportResult.data.factorScores).toBeDefined();
    expect(exportResult.data.trackedOpportunities).toBeDefined();
    expect(exportResult.data.documents).toBeDefined();
    expect(exportResult.data.documentClaims).toBeDefined();
    expect(exportResult.data.auditEvents).toBeDefined();
    expect(exportResult.data.exportRequests).toBeDefined();
    expect(exportResult.data.deleteRequests).toBeDefined();
    expect(exportResult.data.usageCounters).toBeDefined();
    expect(exportResult.data.subscription).not.toBeUndefined(); // Can be null if no subscription

    // Verify exported content
    expect(exportResult.data.profile?.userId).toBe(testUserId);
    expect(exportResult.data.evidenceItems.length).toBeGreaterThan(0);
    expect(exportResult.data.eligibilityDeclarations.length).toBeGreaterThan(0);
    expect(exportResult.data.consentGrants.length).toBeGreaterThan(0);
    expect(exportResult.data.trackedOpportunities.length).toBeGreaterThan(0);

    // Verify ExportRequest was created
    expect(exportResult.data.exportRequests.length).toBeGreaterThan(0);
  });
});

describe('Data Deletion', () => {
  it('should delete all user data and leave zero rows', async () => {
    // Create test data across multiple models
    const profile = await db.profile.create({
      data: {
        tenantId: testTenantId,
        userId: testUserId,
        headline: 'Test',
      },
    });

    const evidence = await db.evidenceItem.create({
      data: {
        tenantId: testTenantId,
        userId: testUserId,
        kind: 'employment',
        text: 'Test evidence',
      },
    });

    await db.eligibilityDeclaration.create({
      data: {
        tenantId: testTenantId,
        userId: testUserId,
        type: 'workAuth',
        value: 'authorized',
        declaredAt: new Date(),
      },
    });

    await grantConsent(testTenantId, testUserId, 'store_profile', 'test_request');

    const savedSearch = await db.savedSearch.create({
      data: {
        tenantId: testTenantId,
        userId: testUserId,
        name: 'Test Search',
        mode: 'local',
        criteria: {},
        refreshCadence: 'weekly',
      },
    });

    const searchRun = await db.searchRun.create({
      data: {
        tenantId: testTenantId,
        savedSearchId: savedSearch.id,
        startedAt: new Date(),
        status: 'completed',
      },
    });

    const opportunity = await db.trackedOpportunity.create({
      data: {
        tenantId: testTenantId,
        userId: testUserId,
        jobListingId: (
          await db.jobListing.create({
            data: {
              dedupeKey: `test-key-${Date.now()}`,
              canonicalSourceId: (
                await db.source.create({
                  data: {
                    key: `test-source-${Date.now()}`,
                    displayName: 'Test Source',
                    authBasis: 'public-api',
                  },
                })
              ).id,
              title: 'Test Job',
              companyName: 'Test Company',
              lastSeenAt: new Date(),
            },
          })
        ).id,
      },
    });

    const document = await db.document.create({
      data: {
        tenantId: testTenantId,
        userId: testUserId,
        kind: 'resume',
        title: 'Test Document',
        body: 'Test body',
        generatedAt: new Date(),
      },
    });

    // Create OpportunityAssessment with related models (GateEvaluation, FactorScore)
    const jobListing = await db.jobListing.create({
      data: {
        dedupeKey: `assess-key-${Date.now()}`,
        canonicalSourceId: (
          await db.source.create({
            data: {
              key: `assess-source-${Date.now()}`,
              displayName: 'Assess Source',
              authBasis: 'public-api',
            },
          })
        ).id,
        title: 'Assessment Job',
        companyName: 'Assessment Company',
        lastSeenAt: new Date(),
      },
    });

    const assessment = await db.opportunityAssessment.create({
      data: {
        tenantId: testTenantId,
        userId: testUserId,
        jobListingId: jobListing.id,
        searchRunId: searchRun.id,
        overallGateStatus: 'eligible',
      },
    });

    await db.factorScore.create({
      data: {
        assessmentId: assessment.id,
        dimension: 'experience',
        value: 0.85,
        confidence: 'high',
        basis: 'declared',
      },
    });

    const gateRule = await db.gateRule.create({
      data: {
        key: `gate-${Date.now()}`,
        label: 'Test Gate',
        appliesTo: 'opportunity',
        evaluatorKey: 'test',
        description: 'Test gate rule',
      },
    });

    await db.gateEvaluation.create({
      data: {
        assessmentId: assessment.id,
        gateRuleKey: gateRule.key,
        result: 'pass',
        reason: 'Test pass',
      },
    });

    // Create SourceQuery and CoverageLog for SearchRun
    const source = await db.source.create({
      data: {
        key: `query-source-${Date.now()}`,
        displayName: 'Query Source',
        authBasis: 'api-key',
      },
    });

    await db.sourceQuery.create({
      data: {
        searchRunId: searchRun.id,
        sourceId: source.id,
        queryText: 'test query',
        issuedAt: new Date(),
        itemsReturned: 10,
        rateLimited: false,
        truncated: false,
      },
    });

    await db.coverageLog.create({
      data: {
        searchRunId: searchRun.id,
        sourcesSearched: [],
        authBasisSummary: 'public-api',
        queriesIssued: 1,
        listingsRetrieved: 10,
        blindSpots: [],
        disclaimerVersion: '1.0',
      },
    });

    // Create DocumentClaim (related to Document)
    await db.documentClaim.create({
      data: {
        documentId: document.id,
        claimText: 'Test claim',
        evidenceItemId: evidence.id,
        transformation: 'verbatim',
      },
    });

    // Verify data exists
    expect(
      await db.profile.findUnique({
        where: { userId: testUserId },
      })
    ).toBeDefined();
    expect(
      await db.evidenceItem.count({
        where: { tenantId: testTenantId, userId: testUserId },
      })
    ).toBeGreaterThan(0);
    expect(
      await db.eligibilityDeclaration.count({
        where: { tenantId: testTenantId, userId: testUserId },
      })
    ).toBeGreaterThan(0);
    expect(
      await db.consentGrant.count({
        where: { tenantId: testTenantId, userId: testUserId },
      })
    ).toBeGreaterThan(0);

    // Delete user data
    await deleteUserData(testTenantId, testUserId);

    // Verify all user-scoped data is deleted
    expect(
      await db.profile.count({
        where: { tenantId: testTenantId, userId: testUserId },
      })
    ).toBe(0);

    expect(
      await db.evidenceItem.count({
        where: { tenantId: testTenantId, userId: testUserId },
      })
    ).toBe(0);

    expect(
      await db.eligibilityDeclaration.count({
        where: { tenantId: testTenantId, userId: testUserId },
      })
    ).toBe(0);

    expect(
      await db.consentGrant.count({
        where: { tenantId: testTenantId, userId: testUserId },
      })
    ).toBe(0);

    expect(
      await db.savedSearch.count({
        where: { tenantId: testTenantId, userId: testUserId },
      })
    ).toBe(0);

    expect(
      await db.searchRun.count({
        where: {
          tenantId: testTenantId,
          savedSearch: { userId: testUserId },
        },
      })
    ).toBe(0);

    expect(
      await db.trackedOpportunity.count({
        where: { tenantId: testTenantId, userId: testUserId },
      })
    ).toBe(0);

    expect(
      await db.document.count({
        where: { tenantId: testTenantId, userId: testUserId },
      })
    ).toBe(0);

    expect(
      await db.exportRequest.count({
        where: { tenantId: testTenantId, userId: testUserId },
      })
    ).toBe(0);

    expect(
      await db.opportunityAssessment.count({
        where: { tenantId: testTenantId, userId: testUserId },
      })
    ).toBe(0);

    // Verify related models for deleted primary models are also deleted
    expect(
      await db.factorScore.count({
        where: {
          assessment: { tenantId: testTenantId, userId: testUserId },
        },
      })
    ).toBe(0);

    expect(
      await db.gateEvaluation.count({
        where: {
          assessment: { tenantId: testTenantId, userId: testUserId },
        },
      })
    ).toBe(0);

    expect(
      await db.sourceQuery.count({
        where: {
          searchRun: {
            tenantId: testTenantId,
            savedSearch: { userId: testUserId },
          },
        },
      })
    ).toBe(0);

    expect(
      await db.coverageLog.count({
        where: {
          searchRun: {
            tenantId: testTenantId,
            savedSearch: { userId: testUserId },
          },
        },
      })
    ).toBe(0);

    expect(
      await db.documentClaim.count({
        where: {
          document: { tenantId: testTenantId, userId: testUserId },
        },
      })
    ).toBe(0);

    // Verify DeleteRequest was created
    const deleteRequest = await db.deleteRequest.findFirst({
      where: { tenantId: testTenantId, userId: testUserId },
    });
    expect(deleteRequest).toBeDefined();
    expect(deleteRequest?.completedAt).not.toBeNull();

    // Verify one anonymized AuditEvent was created
    const auditEvents = await db.auditEvent.findMany({
      where: { tenantId: testTenantId },
    });
    const deletionAuditEvent = auditEvents.find(
      (ae) => ae.action === 'user_data_deleted'
    );
    expect(deletionAuditEvent).toBeDefined();
    expect(deletionAuditEvent?.userId).toBeNull();
  });
});
