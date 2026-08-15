// No Zod schema here by design: this endpoint verifies a Stripe signature over
// the raw request body (see the `stripe` package's `webhooks.constructEvent`),
// not a parsed JSON schema — parsing the body before signature verification
// would defeat the verification.
import { NextResponse } from 'next/server';
import { handleWebhookEvent } from '@/lib/stripe';

export async function POST(request: Request) {
  try {
    // Get the signature from the header
    const signature = request.headers.get('stripe-signature');

    if (!signature) {
      return NextResponse.json(
        { error: 'Missing stripe-signature header' },
        { status: 400 }
      );
    }

    // Read the raw body as text (required for signature verification)
    const rawBody = await request.text();

    // Handle the webhook event
    await handleWebhookEvent(rawBody, signature);

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('Webhook error:', message, error);

    // Return 400 for signature verification failures, 500 for other errors
    const statusCode = message.includes('signature') ? 400 : 500;
    return NextResponse.json(
      { error: message },
      { status: statusCode }
    );
  }
}
