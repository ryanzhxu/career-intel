/**
 * Route-level tests for POST /api/webhooks/stripe.
 *
 * Unlike src/lib/__tests__/stripe.test.ts (which mocks the `stripe` package
 * entirely to unit-test handleWebhookEvent's dispatch logic), this file does
 * NOT mock `stripe`. It uses the real Stripe SDK's
 * `webhooks.generateTestHeaderString` helper to sign a real payload with a
 * real HMAC secret, then POSTs it to the real route handler, so the actual
 * signature-verification code path (not a stand-in) is exercised.
 *
 * The event type used (customer.subscription.updated) touches no external
 * Stripe API — only a DB lookup — so no network call is made even though the
 * module-level `stripe` client only has a dummy API key in this test env.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import { stripe } from '@/lib/stripe';
import { POST } from '../stripe/route';

const WEBHOOK_SECRET = 'whsec_test_secret_for_route_test';

describe('POST /api/webhooks/stripe', () => {
  beforeEach(() => {
    process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
  });

  it('accepts a request with a valid Stripe signature', async () => {
    const event = {
      id: 'evt_route_valid_123',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_route_nonexistent', // not in DB — handler silently ignores it
          status: 'active',
          current_period_end: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
        },
      },
    };
    const payload = JSON.stringify(event);
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: WEBHOOK_SECRET,
    });

    const request = new Request('http://localhost/api/webhooks/stripe', {
      method: 'POST',
      headers: { 'stripe-signature': signature },
      body: payload,
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);

    // The event was recorded, proving it went through real verification and
    // real dispatch, not a short-circuit.
    const processed = await db.processedStripeEvent.findUnique({
      where: { id: event.id },
    });
    expect(processed).not.toBeNull();
  });

  it('rejects a request with an invalid signature', async () => {
    const payload = JSON.stringify({
      id: 'evt_route_invalid_123',
      type: 'customer.subscription.updated',
      data: { object: { id: 'sub_whatever' } },
    });

    const request = new Request('http://localhost/api/webhooks/stripe', {
      method: 'POST',
      headers: { 'stripe-signature': 't=1700000000,v1=deadbeefdeadbeefdeadbeefdeadbeef' },
      body: payload,
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toMatch(/signature/i);
  });

  it('rejects a request with a missing stripe-signature header', async () => {
    const request = new Request('http://localhost/api/webhooks/stripe', {
      method: 'POST',
      body: JSON.stringify({ id: 'evt_route_missing_sig' }),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);

    const data = await response.json();
    expect(data.error).toMatch(/stripe-signature/i);
  });
});
