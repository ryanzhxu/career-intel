import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import { hasCompletedIntake } from '@/lib/onboarding-status';

describe('onboarding-status', () => {
  let testTenantId: string;
  let testUserId: string;

  beforeEach(async () => {
    // Clean up test data
    await db.profile.deleteMany({});
    await db.user.deleteMany({});
    await db.tenant.deleteMany({});

    // Create a test tenant
    const tenant = await db.tenant.create({
      data: {
        name: 'Test Tenant',
      },
    });
    testTenantId = tenant.id;

    // Create a test user without a profile
    const user = await db.user.create({
      data: {
        tenantId: testTenantId,
        email: `test-${Date.now()}@example.com`,
      },
    });
    testUserId = user.id;
  });

  describe('hasCompletedIntake', () => {
    it('returns false when user has no Profile row', async () => {
      const result = await hasCompletedIntake(testUserId);
      expect(result).toBe(false);
    });

    it('returns true after a Profile row is created', async () => {
      // Initially should be false
      let result = await hasCompletedIntake(testUserId);
      expect(result).toBe(false);

      // Create a Profile row (simulating intake completion)
      await db.profile.create({
        data: {
          tenantId: testTenantId,
          userId: testUserId,
        },
      });

      // Now should be true
      result = await hasCompletedIntake(testUserId);
      expect(result).toBe(true);
    });

    it('returns true even if Profile has no optional fields set', async () => {
      // Create a minimal Profile (only tenantId and userId)
      await db.profile.create({
        data: {
          tenantId: testTenantId,
          userId: testUserId,
        },
      });

      const result = await hasCompletedIntake(testUserId);
      expect(result).toBe(true);
    });
  });
});
