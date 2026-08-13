// Consent management: grant, revoke, and query user consent for specific scopes.
import { db } from './db';
import { CONSENT_SCOPES, type ConsentScope } from './types';

/**
 * Check if a user has an active (non-revoked) consent grant for a scope.
 * A scope is granted only if a ConsentGrant row exists with revokedAt === null.
 */
export async function hasConsent(
  tenantId: string,
  userId: string,
  scope: ConsentScope
): Promise<boolean> {
  const grant = await db.consentGrant.findFirst({
    where: {
      tenantId,
      userId,
      scope,
      revokedAt: null,
    },
  });

  return !!grant;
}

/**
 * Grant consent for a scope. Creates a new ConsentGrant row with grantedAt set to now
 * and revokedAt as null. If a grant for this scope already exists, it updates the
 * existing row to un-revoke it.
 */
export async function grantConsent(
  tenantId: string,
  userId: string,
  scope: ConsentScope,
  sourceOfRequest: string
): Promise<void> {
  const existing = await db.consentGrant.findFirst({
    where: {
      tenantId,
      userId,
      scope,
    },
  });

  if (existing) {
    // Un-revoke if previously revoked
    await db.consentGrant.update({
      where: { id: existing.id },
      data: {
        revokedAt: null,
        grantedAt: new Date(),
        sourceOfRequest,
      },
    });
  } else {
    // Create new grant
    await db.consentGrant.create({
      data: {
        tenantId,
        userId,
        scope,
        grantedAt: new Date(),
        sourceOfRequest,
      },
    });
  }
}

/**
 * Revoke consent for a scope. Sets revokedAt to now without deleting the row.
 * This preserves the history of grants and revokes.
 */
export async function revokeConsent(
  tenantId: string,
  userId: string,
  scope: ConsentScope
): Promise<void> {
  const grant = await db.consentGrant.findFirst({
    where: {
      tenantId,
      userId,
      scope,
    },
  });

  if (grant) {
    await db.consentGrant.update({
      where: { id: grant.id },
      data: {
        revokedAt: new Date(),
      },
    });
  }
}

/**
 * List all consent grants for a user, with their grant and revoke timestamps.
 * Includes both active and revoked grants.
 */
export async function listConsents(
  tenantId: string,
  userId: string
): Promise<Array<{ scope: string; grantedAt: Date; revokedAt: Date | null }>> {
  const grants = await db.consentGrant.findMany({
    where: {
      tenantId,
      userId,
    },
    select: {
      scope: true,
      grantedAt: true,
      revokedAt: true,
    },
    orderBy: {
      createdAt: 'asc',
    },
  });

  return grants;
}
