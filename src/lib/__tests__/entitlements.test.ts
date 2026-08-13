import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import { getEntitlements } from '@/lib/entitlements';
import { checkQuota, incrementUsage } from '@/lib/usage';

describe('Entitlements and Usage', () => {
  let tenantId: string;
  let freeTenantId: string;
  let focusTenantId: string;
  let relocateTenantId: string;
  let pausedTenantId: string;

  beforeEach(async () => {
    // Clean up and create fresh test data
    await db.usageCounter.deleteMany({});
    await db.subscription.deleteMany({});
    await db.tenant.deleteMany({});
    await db.price.deleteMany({});
    await db.plan.deleteMany({});

    // Seed plans
    const freePlan = await db.plan.create({
      data: {
        key: 'free',
        displayName: 'Scan',
        features: {
          savedSearches: 1,
          refreshCadence: 'weekly',
          resultsPerRefresh: 25,
          modes: ['local'],
          corridors: 0,
          gates: 'basic',
          trackedItems: 20,
          evidenceTailoring: false,
          feasibilityPlanner: false,
          documentProvenance: false,
          historyRetentionDays: 30,
          exportDelete: true,
        },
      },
    });

    const focusPlan = await db.plan.create({
      data: {
        key: 'focus',
        displayName: 'Focus',
        features: {
          savedSearches: 3,
          refreshCadence: 'daily',
          resultsPerRefresh: 150,
          modes: ['local', 'relocation', 'dual'],
          corridors: 2,
          gates: 'full',
          trackedItems: null,
          evidenceTailoring: true,
          feasibilityPlanner: false,
          documentProvenance: true,
          historyRetentionDays: 365,
          exportDelete: true,
        },
      },
    });

    const relocatePlan = await db.plan.create({
      data: {
        key: 'relocate',
        displayName: 'Relocate',
        features: {
          savedSearches: 10,
          refreshCadence: 'twice-daily',
          resultsPerRefresh: null,
          modes: ['local', 'relocation', 'dual'],
          corridors: null,
          gates: 'full',
          trackedItems: null,
          evidenceTailoring: true,
          feasibilityPlanner: true,
          documentProvenance: true,
          historyRetentionDays: 730,
          exportDelete: true,
        },
      },
    });

    // Create test tenants
    const tenant1 = await db.tenant.create({
      data: { name: 'Tenant with no subscription' },
    });
    tenantId = tenant1.id;

    const tenant2 = await db.tenant.create({
      data: { name: 'Free tenant' },
    });
    freeTenantId = tenant2.id;

    const tenant3 = await db.tenant.create({
      data: { name: 'Focus tenant' },
    });
    focusTenantId = tenant3.id;

    const tenant4 = await db.tenant.create({
      data: { name: 'Relocate tenant' },
    });
    relocateTenantId = tenant4.id;

    const tenant5 = await db.tenant.create({
      data: { name: 'Paused tenant' },
    });
    pausedTenantId = tenant5.id;

    // Create subscriptions
    await db.subscription.create({
      data: {
        tenantId: freeTenantId,
        planKey: 'free',
        term: 'month',
        status: 'active',
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        pausedUntil: null,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      },
    });

    await db.subscription.create({
      data: {
        tenantId: focusTenantId,
        planKey: 'focus',
        term: 'month',
        status: 'active',
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        pausedUntil: null,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      },
    });

    await db.subscription.create({
      data: {
        tenantId: relocateTenantId,
        planKey: 'relocate',
        term: 'month',
        status: 'active',
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        pausedUntil: null,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      },
    });

    // Create a paused subscription (pausedUntil in the future)
    await db.subscription.create({
      data: {
        tenantId: pausedTenantId,
        planKey: 'relocate',
        term: 'month',
        status: 'active',
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        pausedUntil: new Date(Date.now() + 24 * 60 * 60 * 1000), // 1 day in the future
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      },
    });
  });

  it('a tenant with no subscription gets free entitlements', async () => {
    const entitlements = await getEntitlements(tenantId);
    expect(entitlements.planKey).toBe('free');
    expect(entitlements.maxSavedSearches).toBe(1);
  });

  it('free tenant: checkQuota allowed at 0 used, blocked at 1 used', async () => {
    const quotaCheck0 = await checkQuota(freeTenantId, 'saved_searches');
    expect(quotaCheck0.allowed).toBe(true);
    expect(quotaCheck0.used).toBe(0);
    expect(quotaCheck0.limit).toBe(1);

    // Increment usage
    await incrementUsage(freeTenantId, 'saved_searches');

    const quotaCheck1 = await checkQuota(freeTenantId, 'saved_searches');
    expect(quotaCheck1.allowed).toBe(false);
    expect(quotaCheck1.used).toBe(1);
    expect(quotaCheck1.limit).toBe(1);
  });

  it('focus tenant: blocked at 3 used', async () => {
    // Increment 3 times
    await incrementUsage(focusTenantId, 'saved_searches');
    await incrementUsage(focusTenantId, 'saved_searches');
    await incrementUsage(focusTenantId, 'saved_searches');

    const quotaCheck = await checkQuota(focusTenantId, 'saved_searches');
    expect(quotaCheck.used).toBe(3);
    expect(quotaCheck.limit).toBe(3);
    expect(quotaCheck.allowed).toBe(false);
  });

  it('relocate tenant: corridors limit is null and checkQuota returns allowed:true even at 999 used', async () => {
    // Manually set usage to 999 to test unlimited case
    const periodStart = new Date();
    periodStart.setUTCDate(1);
    periodStart.setUTCHours(0, 0, 0, 0);

    await db.usageCounter.create({
      data: {
        tenantId: relocateTenantId,
        metric: 'corridors',
        periodStart,
        value: 999,
      },
    });

    const quotaCheck = await checkQuota(relocateTenantId, 'corridors');
    expect(quotaCheck.limit).toBe(Infinity);
    expect(quotaCheck.used).toBe(999);
    expect(quotaCheck.allowed).toBe(true);
  });

  it('a paused subscription falls back to free', async () => {
    const entitlements = await getEntitlements(pausedTenantId);
    expect(entitlements.planKey).toBe('free');
    expect(entitlements.maxSavedSearches).toBe(1);
  });
});
