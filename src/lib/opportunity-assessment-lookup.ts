// Resolves the most relevant OpportunityAssessment id for a (tenant, listing)
// pair, optionally narrowed to one search run. Used by the opportunity detail
// page to decide whether an assessment exists to fetch at all — this file
// does no fetching itself, just the id lookup, scoped by tenantId like every
// other query in this codebase.
import { db } from '@/lib/db';

export async function findAssessmentId(
  tenantId: string,
  jobListingId: string,
  searchRunId?: string
): Promise<string | null> {
  const assessment = await db.opportunityAssessment.findFirst({
    where: {
      tenantId,
      jobListingId,
      ...(searchRunId ? { searchRunId } : {}),
    },
    orderBy: { createdAt: 'desc' },
  });

  return assessment?.id ?? null;
}
