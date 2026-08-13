// STUB — no business logic. Later tasks implement Stripe billing portal session creation.
import { NextResponse } from 'next/server';
import { BillingPortalRequestSchema } from '@/lib/contracts/billing';

export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  BillingPortalRequestSchema.safeParse(json);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
