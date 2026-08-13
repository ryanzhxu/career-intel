// STUB — no business logic. Later tasks implement Stripe Checkout session creation.
import { NextResponse } from 'next/server';
import { BillingCheckoutRequestSchema } from '@/lib/contracts/billing';

export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  BillingCheckoutRequestSchema.safeParse(json);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
