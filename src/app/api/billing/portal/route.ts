import { NextResponse } from 'next/server';
import { BillingPortalRequestSchema } from '@/lib/contracts/billing';
import { requireTenant } from '@/lib/tenant';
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
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('Portal error:', message, error);
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
