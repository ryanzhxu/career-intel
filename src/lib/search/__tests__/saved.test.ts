/**
 * Tests for SavedSearch CRUD operations.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import {
  createSavedSearch,
  updateSavedSearch,
  getSavedSearch,
  listSavedSearches,
  deleteSavedSearch,
} from '@/lib/search/saved';

describe('SavedSearch CRUD', () => {
  let tenantId: string;
  let userId: string;

  beforeEach(async () => {
    // Clean up in order
    await db.savedSearch.deleteMany({});
    await db.usageCounter.deleteMany({});
    await db.user.deleteMany({});
    await db.subscription.deleteMany({});
    await db.plan.deleteMany({});
    await db.tenant.deleteMany({});

    // Create test tenant and user
    const tenant = await db.tenant.create({
      data: { name: 'Test Tenant' },
    });
    tenantId = tenant.id;

    const user = await db.user.create({
      data: {
        tenantId,
        email: 'test@example.com',
        name: 'Test User',
      },
    });
    userId = user.id;

    // Create plan and subscription
    const plan = await db.plan.create({
      data: {
        key: 'pro',
        displayName: 'Pro',
        features: {
          savedSearches: 100,
          trackedItems: 1000,
        },
      },
    });

    await db.subscription.create({
      data: {
        tenantId,
        planKey: 'pro',
        status: 'active',
        term: 'annual',
      },
    });
  });

  it('creates a new saved search', async () => {
    const result = await createSavedSearch(tenantId, userId, {
      name: 'Test Search',
      mode: 'local',
      criteria: { keywords: ['engineer'] },
      refreshCadence: 'weekly',
      active: true,
    } as any);

    expect(result.id).toBeDefined();
    expect(result.name).toBe('Test Search');
    expect(result.mode).toBe('local');
    expect(result.criteria.keywords).toContain('engineer');
  });

  it('updates an existing saved search', async () => {
    const created = await createSavedSearch(tenantId, userId, {
      name: 'Original',
      mode: 'local',
      criteria: { keywords: ['engineer'] },
      refreshCadence: 'weekly',
      active: true,
    } as any);

    const updated = await updateSavedSearch(tenantId, userId, created.id, {
      name: 'Updated',
      mode: 'relocation',
      criteria: { keywords: ['designer'] },
      refreshCadence: 'daily',
      active: false,
    });

    expect(updated.name).toBe('Updated');
    expect(updated.mode).toBe('relocation');
    expect(updated.criteria.keywords).toContain('designer');
  });

  it('retrieves a saved search by ID', async () => {
    const created = await createSavedSearch(tenantId, userId, {
      name: 'Search 1',
      mode: 'local',
      criteria: { keywords: ['test'] },
      refreshCadence: 'weekly',
      active: true,
    } as any);

    const fetched = await getSavedSearch(tenantId, userId, created.id);

    expect(fetched?.id).toBe(created.id);
    expect(fetched?.name).toBe('Search 1');
  });

  it('returns null when retrieving unowned search', async () => {
    const created = await createSavedSearch(tenantId, userId, {
      name: 'Search 1',
      mode: 'local',
      criteria: { keywords: ['test'] },
      refreshCadence: 'weekly',
      active: true,
    } as any);

    // Create different user
    const otherUser = await db.user.create({
      data: {
        tenantId,
        email: 'other@example.com',
        name: 'Other User',
      },
    });

    const fetched = await getSavedSearch(tenantId, otherUser.id, created.id);
    expect(fetched).toBeNull();
  });

  it('lists all searches for a user', async () => {
    await createSavedSearch(tenantId, userId, {
      name: 'Search 1',
      mode: 'local',
      criteria: { keywords: ['test'] },
      refreshCadence: 'weekly',
      active: true,
    } as any);

    await createSavedSearch(tenantId, userId, {
      name: 'Search 2',
      mode: 'relocation',
      criteria: { keywords: ['engineer'] },
      refreshCadence: 'daily',
      active: true,
    } as any);

    const list = await listSavedSearches(tenantId, userId);

    expect(list.length).toBe(2);
    expect(list[0].name).toBe('Search 2'); // Most recent first
    expect(list[1].name).toBe('Search 1');
  });

  it('deletes a saved search', async () => {
    const created = await createSavedSearch(tenantId, userId, {
      name: 'Delete Me',
      mode: 'local',
      criteria: { keywords: ['test'] },
      refreshCadence: 'weekly',
      active: true,
    } as any);

    await deleteSavedSearch(tenantId, userId, created.id);

    const fetched = await getSavedSearch(tenantId, userId, created.id);
    expect(fetched).toBeNull();
  });

  it('enforces quota on create', async () => {
    // Set limit to 1
    await db.plan.update({
      where: { key: 'pro' },
      data: {
        features: {
          savedSearches: 1,
          trackedItems: 1000,
        },
      },
    });

    // Create first search should work
    const first = await createSavedSearch(tenantId, userId, {
      name: 'First',
      mode: 'local',
      criteria: { keywords: ['test'] },
      refreshCadence: 'weekly',
      active: true,
    } as any);
    expect(first.id).toBeDefined();

    // Create second should fail
    try {
      await createSavedSearch(tenantId, userId, {
        name: 'Second',
        mode: 'local',
        criteria: { keywords: ['test'] },
        refreshCadence: 'weekly',
        active: true,
      } as any);
      expect.fail('Should have thrown quota error');
    } catch (error) {
      expect((error as Error).message).toContain('Quota exceeded');
    }
  });
});
