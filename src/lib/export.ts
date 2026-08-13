// Export all user data across every relevant model.
import { db } from './db';

/**
 * Export all data for a user across every user-scoped model.
 *
 * Models included (in dependency order):
 * - Profile: user profile information
 * - EvidenceItem: evidence items (employment, education, credentials, skills)
 * - EligibilityDeclaration: eligibility declarations
 * - ConsentGrant: consent grant history
 * - SavedSearch: saved search configurations
 * - SearchRun: search runs tied to SavedSearches
 * - OpportunityAssessment: job opportunity assessments for this user
 * - TrackedOpportunity: tracked opportunities
 * - Document: generated documents
 * - AuditEvent: audit log entries for this user
 * - ExportRequest: export request history
 * - DeleteRequest: delete request history
 * - UsageCounter: tenant-level usage metrics
 * - Subscription: tenant-level subscription info
 *
 * Child models included for context:
 * - SourceQuery: queries issued during SearchRun
 * - CoverageLog: coverage metadata for SearchRun
 * - RawListing: raw listings from sources
 * - GateEvaluation: gate evaluation results
 * - FactorScore: factor scores from assessments
 * - DocumentClaim: claims within documents
 *
 * Note: JobListing and related source models are NOT included as they are
 * global reference data not scoped to this user.
 */
export async function exportUserData(tenantId: string, userId: string) {
  const [
    profile,
    evidenceItems,
    eligibilityDeclarations,
    consentGrants,
    savedSearches,
    opportunityAssessments,
    trackedOpportunities,
    documents,
    auditEvents,
    exportRequests,
    deleteRequests,
    usageCounters,
    subscription,
  ] = await Promise.all([
    db.profile.findUnique({
      where: { userId },
    }),
    db.evidenceItem.findMany({
      where: { tenantId, userId },
    }),
    db.eligibilityDeclaration.findMany({
      where: { tenantId, userId },
    }),
    db.consentGrant.findMany({
      where: { tenantId, userId },
    }),
    db.savedSearch.findMany({
      where: { tenantId, userId },
    }),
    db.opportunityAssessment.findMany({
      where: { tenantId, userId },
    }),
    db.trackedOpportunity.findMany({
      where: { tenantId, userId },
    }),
    db.document.findMany({
      where: { tenantId, userId },
    }),
    db.auditEvent.findMany({
      where: { tenantId, userId },
    }),
    db.exportRequest.findMany({
      where: { tenantId, userId },
    }),
    db.deleteRequest.findMany({
      where: { tenantId, userId },
    }),
    db.usageCounter.findMany({
      where: { tenantId },
    }),
    db.subscription.findUnique({
      where: { tenantId },
    }),
  ]);

  // Query SearchRun for all SavedSearches
  const searchRuns = await db.searchRun.findMany({
    where: {
      tenantId,
      savedSearch: {
        userId,
      },
    },
  });

  // Query SourceQuery for all SearchRuns
  const sourceQueries = await db.sourceQuery.findMany({
    where: {
      searchRun: {
        id: {
          in: searchRuns.map((sr) => sr.id),
        },
      },
    },
  });

  // Query CoverageLog for all SearchRuns
  const coverageLogs = await db.coverageLog.findMany({
    where: {
      searchRun: {
        id: {
          in: searchRuns.map((sr) => sr.id),
        },
      },
    },
  });

  // Query RawListing for all SourceQueries
  const rawListings = await db.rawListing.findMany({
    where: {
      sourceQuery: {
        id: {
          in: sourceQueries.map((sq) => sq.id),
        },
      },
    },
  });

  // Query GateEvaluation for all OpportunityAssessments
  const gateEvaluations = await db.gateEvaluation.findMany({
    where: {
      assessment: {
        id: {
          in: opportunityAssessments.map((oa) => oa.id),
        },
      },
    },
  });

  // Query FactorScore for all OpportunityAssessments
  const factorScores = await db.factorScore.findMany({
    where: {
      assessment: {
        id: {
          in: opportunityAssessments.map((oa) => oa.id),
        },
      },
    },
  });

  // Query DocumentClaim for all Documents
  const documentClaims = await db.documentClaim.findMany({
    where: {
      document: {
        id: {
          in: documents.map((d) => d.id),
        },
      },
    },
  });

  // Create the export record
  const exportRequest = await db.exportRequest.create({
    data: {
      tenantId,
      userId,
      requestedAt: new Date(),
      completedAt: new Date(),
    },
  });

  // Return all data as a plain JSON-serializable object
  return {
    exportId: exportRequest.id,
    requestedAt: exportRequest.requestedAt.toISOString(),
    completedAt: exportRequest.completedAt?.toISOString() ?? new Date().toISOString(),
    data: {
      profile,
      evidenceItems,
      eligibilityDeclarations,
      consentGrants,
      savedSearches,
      searchRuns,
      sourceQueries,
      coverageLogs,
      rawListings,
      opportunityAssessments,
      gateEvaluations,
      factorScores,
      trackedOpportunities,
      documents,
      documentClaims,
      auditEvents,
      exportRequests: [...exportRequests, exportRequest],
      deleteRequests,
      usageCounters,
      subscription,
    },
  };
}
