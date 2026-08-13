// Every DB query in this codebase must be scoped by the tenantId returned here.
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
//
// requireTenant() is the single entry point every API route uses to resolve
// "who is calling, and which tenant do they belong to." T-02 configures the
// real NextAuth providers/adapter in src/lib/auth.ts; until then getServerSession
// always returns null and requireTenant always throws UnauthorizedError, which
// is the correct fail-closed behavior for a stub.
import type { NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export class UnauthorizedError extends Error {
  constructor(message = 'Unauthorized') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

// Shape of session.user once T-02 wires up the session callback to include
// the app-level user id and tenantId (NextAuth's default session.user only
// has name/email/image). Cast here is a documented placeholder, not a claim
// that this shape exists today.
interface SessionUser {
  id?: string;
  tenantId?: string;
}

export async function requireTenant(
  _req?: NextRequest
): Promise<{ tenantId: string; userId: string }> {
  const session = await getServerSession(authOptions);
  const user = session?.user as SessionUser | undefined;

  if (!session || !user?.id || !user?.tenantId) {
    throw new UnauthorizedError();
  }

  return { tenantId: user.tenantId, userId: user.id };
}
