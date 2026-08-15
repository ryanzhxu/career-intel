/**
 * SavedSearch CRUD operations scoped by tenant.
 * Enforces quota checks on creation.
 */

import type { PrismaClient } from '@prisma/client';
import { db as defaultDb } from '@/lib/db';
import { checkQuota, incrementUsage } from '@/lib/usage';
import type { SavedSearchRequest, SavedSearchResponse } from '@/lib/contracts/search';

/**
 * Create a new saved search for a user.
 * Enforces the saved_searches quota; throws if over limit.
 */
export async function createSavedSearch(
  tenantId: string,
  userId: string,
  request: SavedSearchRequest,
  database: PrismaClient = defaultDb
): Promise<SavedSearchResponse> {
  // Check quota before creating
  const quota = await checkQuota(tenantId, 'saved_searches');
  if (!quota.allowed) {
    throw new Error(
      `Quota exceeded: saved searches limit is ${quota.limit}, currently at ${quota.used}`
    );
  }

  const created = await database.savedSearch.create({
    data: {
      tenantId,
      userId,
      name: request.name,
      mode: request.mode,
      criteria: request.criteria,
      refreshCadence: request.refreshCadence,
      active: request.active ?? true,
    },
  });

  await incrementUsage(tenantId, 'saved_searches');

  return {
    id: created.id,
    name: created.name,
    mode: created.mode as any,
    criteria: created.criteria as typeof request.criteria,
    refreshCadence: created.refreshCadence as any,
    active: created.active,
  };
}

/**
 * Update an existing saved search.
 * Only the search owner (userId) can update their own search.
 */
export async function updateSavedSearch(
  tenantId: string,
  userId: string,
  searchId: string,
  request: SavedSearchRequest,
  database: PrismaClient = defaultDb
): Promise<SavedSearchResponse> {
  // Verify ownership: the saved search must belong to this user+tenant
  const existing = await database.savedSearch.findUnique({
    where: { id: searchId },
  });

  if (!existing || existing.tenantId !== tenantId || existing.userId !== userId) {
    throw new Error('Saved search not found or access denied');
  }

  const updated = await database.savedSearch.update({
    where: { id: searchId },
    data: {
      name: request.name,
      mode: request.mode,
      criteria: request.criteria,
      refreshCadence: request.refreshCadence,
      active: request.active ?? true,
    },
  });

  return {
    id: updated.id,
    name: updated.name,
    mode: updated.mode as any,
    criteria: updated.criteria as typeof request.criteria,
    refreshCadence: updated.refreshCadence as any,
    active: updated.active,
  };
}

/**
 * Get a saved search by ID, verifying ownership.
 */
export async function getSavedSearch(
  tenantId: string,
  userId: string,
  searchId: string,
  database: PrismaClient = defaultDb
): Promise<SavedSearchResponse | null> {
  const search = await database.savedSearch.findUnique({
    where: { id: searchId },
  });

  if (!search || search.tenantId !== tenantId || search.userId !== userId) {
    return null;
  }

  return {
    id: search.id,
    name: search.name,
    mode: search.mode as any,
    criteria: search.criteria as any,
    refreshCadence: search.refreshCadence as any,
    active: search.active,
  };
}

/**
 * List all saved searches for a user.
 */
export async function listSavedSearches(
  tenantId: string,
  userId: string,
  database: PrismaClient = defaultDb
): Promise<SavedSearchResponse[]> {
  const searches = await database.savedSearch.findMany({
    where: {
      tenantId,
      userId,
    },
    orderBy: { createdAt: 'desc' },
  });

  return searches.map((search) => ({
    id: search.id,
    name: search.name,
    mode: search.mode as any,
    criteria: search.criteria as any,
    refreshCadence: search.refreshCadence as any,
    active: search.active,
  }));
}

/**
 * Delete a saved search by ID, verifying ownership.
 */
export async function deleteSavedSearch(
  tenantId: string,
  userId: string,
  searchId: string,
  database: PrismaClient = defaultDb
): Promise<void> {
  const existing = await database.savedSearch.findUnique({
    where: { id: searchId },
  });

  if (!existing || existing.tenantId !== tenantId || existing.userId !== userId) {
    throw new Error('Saved search not found or access denied');
  }

  await database.savedSearch.delete({
    where: { id: searchId },
  });
}
