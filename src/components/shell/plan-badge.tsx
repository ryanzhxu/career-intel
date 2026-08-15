import { db } from '@/lib/db';
import { getEntitlements } from '@/lib/entitlements';
import { Badge } from '@/components/ui/badge';

interface PlanBadgeProps {
  tenantId: string;
}

export async function PlanBadge({ tenantId }: PlanBadgeProps) {
  try {
    const entitlements = await getEntitlements(tenantId);

    // Fetch the plan display name from the database
    const plan = await db.plan.findUnique({
      where: { key: entitlements.planKey },
    });

    const planName = plan?.displayName || 'Scan';

    return (
      <Badge variant="outline" className="text-xs">
        {planName}
      </Badge>
    );
  } catch (error) {
    // Gracefully fall back to free tier on any error
    return (
      <Badge variant="outline" className="text-xs">
        Scan
      </Badge>
    );
  }
}
