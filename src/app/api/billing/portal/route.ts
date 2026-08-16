import { NextResponse } from 'next/server';
import { BillingPortalRequestSchema } from '@/lib/contracts/billing';
import { requireTenant, UnauthorizedError } from '@/lib/tenant';
import { createPortalSession } from '@/lib/stripe';

export async function POST(request: Request) {
  try {
    const { tenantId } = await requireTenant();

    const json = await request.json().catch(() => ({}));
    const parsed = BillingPortalRequestSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request body', details: parsed.error.issues },
        { status: 400 }
      );
    }

    // Build return URL
    const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
    const returnUrl = `${baseUrl}/billing`;

    // Create the portal session
    const portalUrl = await createPortalSession(tenantId, returnUrl);

    return NextResponse.json({ portalUrl });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.error('Portal error:', error);
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
}
