// Hard-delete all user data in FK-safe order, with audit trail.
import { db } from './db';

/**
 * Delete all data for a user across every user-scoped model.
 * Performs a hard delete in FK-safe order (children before parents).
 * Keeps one anonymised AuditEvent recording the deletion.
 * Uses a transaction to ensure atomicity.
 *
 * Models deleted (in dependency order):
 * - DocumentClaim
 * - RawListing
 * - GateEvaluation
 * - FactorScore
 * - CoverageLog
 * - SourceQuery
 * - OpportunityAssessment
 * - SearchRun
 * - SavedSearch
 * - EligibilityDeclaration
 * - Document
 * - TrackedOpportunity
 * - EvidenceItem
 * - Account
 * - Session
 * - ConsentGrant
 * - ExportRequest
 * - DeleteRequest
 * - Profile
 * - AuditEvent (deleted, with one anonymized replacement created)
 */
export async function deleteUserData(tenantId: string, userId: string): Promise<void> {
  // Perform all deletions in a single transaction
  await db.$transaction(async (tx) => {
    // Step 1: Delete DocumentClaim rows (references Document, EvidenceItem)
    await tx.documentClaim.deleteMany({
      where: {
        document: {
          tenantId,
          userId,
        },
      },
    });

    // Step 2: Delete RawListing rows (references SourceQuery)
    await tx.rawListing.deleteMany({
      where: {
        sourceQuery: {
          searchRun: {
            tenantId,
            savedSearch: {
              userId,
            },
          },
        },
      },
    });

    // Step 3: Delete GateEvaluation rows (references OpportunityAssessment)
    await tx.gateEvaluation.deleteMany({
      where: {
        assessment: {
          tenantId,
          userId,
        },
      },
    });

    // Step 4: Delete FactorScore rows (references OpportunityAssessment)
    await tx.factorScore.deleteMany({
      where: {
        assessment: {
          tenantId,
          userId,
        },
      },
    });

    // Step 5: Delete CoverageLog rows (references SearchRun)
    await tx.coverageLog.deleteMany({
      where: {
        searchRun: {
          tenantId,
          savedSearch: {
            userId,
          },
        },
      },
    });

    // Step 6: Delete SourceQuery rows (references SearchRun)
    await tx.sourceQuery.deleteMany({
      where: {
        searchRun: {
          tenantId,
          savedSearch: {
            userId,
          },
        },
      },
    });

    // Step 7: Delete OpportunityAssessment rows (references SearchRun, User)
    await tx.opportunityAssessment.deleteMany({
      where: {
        tenantId,
        userId,
      },
    });

    // Step 8: Delete SearchRun rows (references SavedSearch)
    await tx.searchRun.deleteMany({
      where: {
        tenantId,
        savedSearch: {
          userId,
        },
      },
    });

    // Step 9: Delete SavedSearch rows (references User)
    await tx.savedSearch.deleteMany({
      where: {
        tenantId,
        userId,
      },
    });

    // Step 10: Delete EligibilityDeclaration rows (references User, EvidenceItem)
    await tx.eligibilityDeclaration.deleteMany({
      where: {
        tenantId,
        userId,
      },
    });

    // Step 11: Delete Document rows (references User)
    await tx.document.deleteMany({
      where: {
        tenantId,
        userId,
      },
    });

    // Step 12: Delete TrackedOpportunity rows (references User)
    await tx.trackedOpportunity.deleteMany({
      where: {
        tenantId,
        userId,
      },
    });

    // Step 13: Delete EvidenceItem rows (references User)
    await tx.evidenceItem.deleteMany({
      where: {
        tenantId,
        userId,
      },
    });

    // Step 14: Delete Account rows (references User)
    await tx.account.deleteMany({
      where: {
        user: {
          id: userId,
        },
      },
    });

    // Step 15: Delete Session rows (references User)
    await tx.session.deleteMany({
      where: {
        user: {
          id: userId,
        },
      },
    });

    // Step 16: Delete ConsentGrant rows (references User)
    await tx.consentGrant.deleteMany({
      where: {
        tenantId,
        userId,
      },
    });

    // Step 17: Delete ExportRequest rows (references User)
    await tx.exportRequest.deleteMany({
      where: {
        tenantId,
        userId,
      },
    });

    // Step 18: Delete existing DeleteRequest rows (references User)
    // This will be replaced with a new one below
    await tx.deleteRequest.deleteMany({
      where: {
        tenantId,
        userId,
      },
    });

    // Step 19: Delete Profile row (references User)
    await tx.profile.deleteMany({
      where: {
        tenantId,
        userId,
      },
    });

    // Step 20: Delete AuditEvent rows for this user
    // We keep no history from before, but will create one anonymized entry
    await tx.auditEvent.deleteMany({
      where: {
        tenantId,
        userId,
      },
    });

    // Step 21: Create one anonymized AuditEvent to record the deletion
    await tx.auditEvent.create({
      data: {
        tenantId,
        userId: null,
        action: 'user_data_deleted',
        target: 'user',
      },
    });

    // Step 22: Create the DeleteRequest record
    await tx.deleteRequest.create({
      data: {
        tenantId,
        userId,
        requestedAt: new Date(),
        completedAt: new Date(),
      },
    });
  });
}
