import { db } from '@/lib/db';
import { getEntitlements } from '@/lib/entitlements';
import type { QuotaCheck } from '@/lib/types';

/**
 * Get the start of the current UTC month.
 */
function getMonthStart(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * Check a tenant's quota usage for a specific metric.
 *
 * Returns {allowed, used, limit, remaining}. When a limit is null in the plan
 * (meaning unlimited), limit will be Infinity and allowed will always be true.
 * Null limits are NEVER treated as zero — this is critical for correctness.
 */
export async function checkQuota(
  tenantId: string,
  metric: 'saved_searches' | 'results_per_refresh' | 'corridors' | 'tracked_items'
): Promise<QuotaCheck> {
  const entitlements = await getEntitlements(tenantId);
  const periodStart = getMonthStart();

  // Map metric name to entitlements field and look up the limit
  let limit: number;
  switch (metric) {
    case 'saved_searches':
      limit = entitlements.maxSavedSearches;
      break;
    case 'results_per_refresh':
      // This is stored in features JSON, need to fetch it directly
      limit = await getFeatureLimit(entitlements.planKey, 'resultsPerRefresh');
      break;
    case 'corridors':
      // This is stored in features JSON, need to fetch it directly
      limit = await getFeatureLimit(entitlements.planKey, 'corridors');
      break;
    case 'tracked_items':
      limit = entitlements.maxTrackedOpportunities ?? Infinity;
      break;
    default:
      throw new Error(`Unknown metric: ${metric}`);
  }

  // Get current usage for this month
  const usageCounter = await db.usageCounter.findUnique({
    where: {
      tenantId_metric_periodStart: {
        tenantId,
        metric,
        periodStart,
      },
    },
  });

  const used = usageCounter?.value ?? 0;

  // Handle unlimited case: treat null as Infinity
  const effectiveLimit = limit === null ? Infinity : limit;

  return {
    metric,
    limit: effectiveLimit,
    used,
    remaining: effectiveLimit === Infinity ? Infinity : effectiveLimit - used,
    allowed: effectiveLimit === Infinity || used < effectiveLimit,
  };
}

/**
 * Increment a tenant's usage counter for a metric in the current month.
 */
export async function incrementUsage(
  tenantId: string,
  metric: 'saved_searches' | 'results_per_refresh' | 'corridors' | 'tracked_items'
): Promise<void> {
  const periodStart = getMonthStart();

  await db.usageCounter.upsert({
    where: {
      tenantId_metric_periodStart: {
        tenantId,
        metric,
        periodStart,
      },
    },
    update: { value: { increment: 1 } },
    create: {
      tenantId,
      metric,
      periodStart,
      value: 1,
    },
  });
}

/**
 * Helper to fetch a feature limit from the plan's features JSON.
 */
async function getFeatureLimit(planKey: string, featureName: string): Promise<number> {
  const plan = await db.plan.findUnique({
    where: { key: planKey },
  });

  if (!plan) {
    throw new Error(`Plan with key ${planKey} not found`);
  }

  const features = plan.features as any;
  const value = features[featureName];

  // Return Infinity if the value is null (unlimited)
  return value === null ? Infinity : value;
}
