import { requireTenant } from '@/lib/tenant';
import { findAssessmentId } from '@/lib/opportunity-assessment-lookup';
import { OpportunityDetailClient } from './opportunity-detail-client';

interface OpportunityDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ searchRunId?: string | string[] }>;
}

export default async function OpportunityDetailPage({
  params,
  searchParams,
}: OpportunityDetailPageProps) {
  const { id } = await params;
  const sp = await searchParams;
  const searchRunId = Array.isArray(sp.searchRunId) ? sp.searchRunId[0] : sp.searchRunId;

  const { tenantId } = await requireTenant();
  const assessmentId = await findAssessmentId(tenantId, id, searchRunId);

  return <OpportunityDetailClient listingId={id} assessmentId={assessmentId} />;
}
