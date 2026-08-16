import { db } from '@/lib/db';
import type { EntitlementSet, PlanKey } from '@/lib/types';

/**
 * Get the effective entitlements for a tenant.
 *
 * If the tenant has no Subscription, if the subscription status is not active,
 * or if pausedUntil is in the future, returns the 'free' plan entitlements.
 * An absent or lapsed subscription must degrade gracefully to free access
 * rather than error — this ensures service continues without interruption.
 */
export async function getEntitlements(tenantId: string): Promise<EntitlementSet> {
  // Look up the tenant's subscription
  const subscription = await db.subscription.findUnique({
    where: { tenantId },
    include: { tenant: true },
  });

  let planKey: PlanKey = 'free';

  // Determine effective plan: fall back to free if subscription is missing, inactive, or paused
  if (
    subscription &&
    subscription.status === 'active' &&
    (!subscription.pausedUntil || subscription.pausedUntil < new Date())
  ) {
    planKey = subscription.planKey as PlanKey;
  }

  // Fetch the plan and extract features
  const plan = await db.plan.findUnique({
    where: { key: planKey },
  });

  if (!plan) {
    throw new Error(`Plan with key ${planKey} not found`);
  }

  const features = plan.features as any;

  return {
    planKey,
    maxSavedSearches: features.savedSearches,
    maxTrackedOpportunities: features.trackedItems,
    dualLaneSearch: features.modes?.includes('dual') ?? false,
    documentGeneration: features.documentProvenance ?? false,
    seeTopMatchesUnblurred: planKey !== 'free',
  };
}
