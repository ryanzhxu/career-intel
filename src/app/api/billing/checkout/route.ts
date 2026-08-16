import { NextResponse } from 'next/server';
import { BillingCheckoutRequestSchema } from '@/lib/contracts/billing';
import { requireTenant, UnauthorizedError } from '@/lib/tenant';
import { db } from '@/lib/db';
import { createCheckoutSession } from '@/lib/stripe';

export async function POST(request: Request) {
  try {
    const { tenantId } = await requireTenant();

    const json = await request.json().catch(() => ({}));
    const parsed = BillingCheckoutRequestSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request body', details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { planKey, term } = parsed.data;

    // Look up the price for this plan + term combination
    const plan = await db.plan.findUnique({
      where: { key: planKey },
    });

    if (!plan) {
      return NextResponse.json({ error: 'Plan not found' }, { status: 404 });
    }

    const price = await db.price.findFirst({
      where: {
        planId: plan.id,
        term,
      },
    });

    if (!price) {
      return NextResponse.json(
        { error: 'Price for this plan/term not found' },
        { status: 404 }
      );
    }

    // Build success/cancel URLs
    const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
    const successUrl = `${baseUrl}/billing/success`;
    const cancelUrl = `${baseUrl}/billing/cancel`;

    // Create the checkout session
    const checkoutUrl = await createCheckoutSession(
      tenantId,
      price.id,
      successUrl,
      cancelUrl
    );

    return NextResponse.json({ checkoutUrl });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.error('Checkout error:', error);
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
}
