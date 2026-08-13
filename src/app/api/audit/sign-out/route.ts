import { NextRequest, NextResponse } from 'next/server';
import { logAudit } from '@/lib/audit';
import { requireTenant, UnauthorizedError } from '@/lib/tenant';

// Identity comes from the session via requireTenant(), never from the request
// body. An earlier version of this route read userId and tenantId out of the
// JSON body, which let any unauthenticated caller forge audit rows for any
// tenant. Hard rule 6: every write is scoped by the tenantId requireTenant()
// returns.
export async function POST(req: NextRequest) {
  let tenantId: string;
  let userId: string;

  try {
    ({ tenantId, userId } = await requireTenant(req));
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    throw error;
  }

  // logAudit never throws — an audit failure must not block sign-out.
  await logAudit({ tenantId, userId, action: 'user_sign_out' });

  return NextResponse.json({ success: true });
}
