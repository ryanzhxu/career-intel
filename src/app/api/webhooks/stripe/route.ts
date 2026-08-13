// STUB — no business logic. Later tasks implement Stripe webhook handling.
// No Zod schema here by design: this endpoint verifies a Stripe signature over
// the raw request body (see the `stripe` package's `webhooks.constructEvent`),
// not a parsed JSON schema — parsing the body before signature verification
// would defeat the verification.
import { NextResponse } from 'next/server';

export async function POST(_request: Request) {
  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
