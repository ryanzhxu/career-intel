import Stripe from 'stripe';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';

// Stripe client singleton
const globalForStripe = globalThis as unknown as {
  stripe: Stripe | undefined;
};

function createStripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('STRIPE_SECRET_KEY is required in production');
    }
    // During local build/dev when the key is not set, create a dummy that
    // won't be used. This allows the module to load without throwing, but
    // functions will fail if actually called without a real key.
    return new Stripe('sk_test_dummy_unset');
  }
  return new Stripe(key);
}

// Construction is lazy (deferred to first real use, not module import) so
// that `next build`'s route module evaluation — which always runs with
// NODE_ENV=production, even for a local/CI build with no secrets configured
// — never trips the production guard above. The guard still fires the first
// time a payment operation actually runs in production without a key, which
// is the failure this fix targets: no payment operation may silently
// proceed against a dummy key.
let stripeClient: Stripe | undefined;

function getStripeClient(): Stripe {
  if (!stripeClient) {
    stripeClient = globalForStripe.stripe ?? createStripeClient();
    if (process.env.NODE_ENV !== 'production') {
      globalForStripe.stripe = stripeClient;
    }
  }
  return stripeClient;
}

export const stripe: Stripe = new Proxy({} as Stripe, {
  get: (_target, prop, receiver) => Reflect.get(getStripeClient(), prop, receiver),
});

/**
 * Create a Stripe Checkout session for a given price.
 * The session includes success and cancel URLs.
 */
export async function createCheckoutSession(
  tenantId: string,
  priceId: string,
  successUrl: string,
  cancelUrl: string
): Promise<string> {
  // Look up the price to ensure it exists
  const price = await db.price.findUnique({
    where: { id: priceId },
    include: { plan: true },
  });

  if (!price) {
    throw new Error(`Price not found: ${priceId}`);
  }

  if (!price.stripePriceId) {
    throw new Error(
      `Price has no Stripe ID yet: ${priceId}. Run the seed script.`
    );
  }

  // Get or create a Stripe customer for this tenant
  let subscription = await db.subscription.findUnique({
    where: { tenantId },
  });

  let stripeCustomerId = subscription?.stripeCustomerId;

  if (!stripeCustomerId) {
    // Create a new Stripe customer
    const customer = await stripe.customers.create({
      metadata: {
        tenantId,
      },
    });
    stripeCustomerId = customer.id;

    // Store the customer ID (we'll update it after checkout completes)
  }

  // Create the checkout session
  const session = await stripe.checkout.sessions.create({
    customer: stripeCustomerId,
    line_items: [
      {
        price: price.stripePriceId,
        quantity: 1,
      },
    ],
    mode: 'subscription',
    success_url: successUrl,
    cancel_url: cancelUrl,
    metadata: {
      tenantId,
      priceId,
    },
  });

  if (!session.url) {
    throw new Error('Stripe session has no URL');
  }

  return session.url;
}

/**
 * Create a Stripe billing portal session for managing subscriptions.
 * Requires the tenant to have an active Stripe customer ID.
 */
export async function createPortalSession(
  tenantId: string,
  returnUrl: string
): Promise<string> {
  const subscription = await db.subscription.findUnique({
    where: { tenantId },
  });

  if (!subscription?.stripeCustomerId) {
    throw new Error(
      'Tenant has no active Stripe customer. Check subscription.stripeCustomerId.'
    );
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: subscription.stripeCustomerId,
    return_url: returnUrl,
  });

  if (!session.url) {
    throw new Error('Billing portal session has no URL');
  }

  return session.url;
}

/**
 * Handle a Stripe webhook event.
 * Verifies the signature, then dispatches by event type.
 * Must be idempotent: processing the same event.id twice must not double-apply changes.
 */
export async function handleWebhookEvent(
  rawBody: string,
  signature: string
): Promise<void> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? '';

  if (!secret) {
    throw new Error('STRIPE_WEBHOOK_SECRET is not set');
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, secret);
  } catch (err) {
    if (err instanceof Error) {
      throw new Error(`Webhook signature verification failed: ${err.message}`);
    }
    throw err;
  }

  // Idempotency guard: Stripe can redeliver the same event.id (e.g. on a
  // timeout or non-2xx response). Record the event ID before dispatching; if
  // it's already recorded, this is a redelivery and we skip the handler.
  try {
    await db.processedStripeEvent.create({ data: { id: event.id } });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      // Already processed this event.id — skip, this is not an error.
      return;
    }
    throw err;
  }

  switch (event.type) {
    case 'checkout.session.completed':
      await handleCheckoutSessionCompleted(event.data.object as Stripe.Checkout.Session);
      break;
    case 'customer.subscription.updated':
      await handleCustomerSubscriptionUpdated(
        event.data.object as Stripe.Subscription
      );
      break;
    case 'customer.subscription.deleted':
      await handleCustomerSubscriptionDeleted(
        event.data.object as Stripe.Subscription
      );
      break;
    case 'invoice.payment_failed':
      await handleInvoicePaymentFailed(event.data.object as Stripe.Invoice);
      break;
  }
}

/**
 * Handle checkout.session.completed: create or update a Subscription with the purchased plan.
 */
async function handleCheckoutSessionCompleted(session: Stripe.Checkout.Session) {
  if (!session.customer || typeof session.customer !== 'string') {
    throw new Error('Checkout session has no customer ID');
  }

  if (!session.subscription || typeof session.subscription !== 'string') {
    throw new Error('Checkout session has no subscription ID');
  }

  const tenantId = session.metadata?.tenantId;
  if (!tenantId) {
    throw new Error('Checkout session has no tenantId in metadata');
  }

  const priceId = session.metadata?.priceId;
  if (!priceId) {
    throw new Error('Checkout session has no priceId in metadata');
  }

  // Fetch the price to get plan and term info
  const price = await db.price.findUnique({
    where: { id: priceId },
    include: { plan: true },
  });

  if (!price) {
    throw new Error(`Price not found: ${priceId}`);
  }

  // Fetch the subscription from Stripe to get currentPeriodEnd
  const stripeSubscription = await stripe.subscriptions.retrieve(
    session.subscription
  ) as any;

  const currentPeriodEnd = new Date(
    (stripeSubscription.current_period_end) * 1000
  );

  // Upsert the Subscription row
  // Use idempotency: if a subscription already exists with the same stripeSubscriptionId, just verify it matches
  const existingSubscription = await db.subscription.findUnique({
    where: { tenantId },
  });

  if (
    existingSubscription &&
    existingSubscription.stripeSubscriptionId === session.subscription
  ) {
    // Same subscription ID: skip to avoid double-processing
    return;
  }

  await db.subscription.upsert({
    where: { tenantId },
    update: {
      planKey: price.plan.key,
      term: price.term,
      status: 'active',
      currentPeriodEnd,
      stripeCustomerId: session.customer,
      stripeSubscriptionId: session.subscription,
    },
    create: {
      tenantId,
      planKey: price.plan.key,
      term: price.term,
      status: 'active',
      currentPeriodEnd,
      stripeCustomerId: session.customer,
      stripeSubscriptionId: session.subscription,
    },
  });
}

/**
 * Handle customer.subscription.updated: sync status, currentPeriodEnd, and pausedUntil.
 */
async function handleCustomerSubscriptionUpdated(sub: any) {
  // Find the tenant by stripeSubscriptionId
  const subscription = await db.subscription.findFirst({
    where: { stripeSubscriptionId: sub.id },
  });

  if (!subscription) {
    // Subscription doesn't exist in our DB; this can happen for subscriptions
    // created outside this app. Silently ignore.
    return;
  }

  const currentPeriodEnd = new Date(sub.current_period_end * 1000);
  const pauseAt = sub.pause_at;
  const pausedUntil = pauseAt
    ? new Date(pauseAt * 1000)
    : null;

  // Map Stripe status to our internal status
  let status = 'active';
  if (sub.status === 'paused' || pauseAt) {
    status = 'paused';
  } else if (sub.status === 'past_due') {
    status = 'past_due';
  } else if (sub.status === 'unpaid') {
    status = 'unpaid';
  } else if (sub.status === 'canceled') {
    status = 'canceled';
  }

  await db.subscription.update({
    where: { id: subscription.id },
    data: {
      status,
      currentPeriodEnd,
      pausedUntil,
    },
  });
}

/**
 * Handle customer.subscription.deleted: set subscription status to canceled.
 * This causes getEntitlements to fall back to free tier, per the fallback logic.
 * NEVER delete the Subscription row (hard rule 2).
 */
async function handleCustomerSubscriptionDeleted(sub: Stripe.Subscription) {
  // Find the subscription by stripeSubscriptionId
  const subscription = await db.subscription.findFirst({
    where: { stripeSubscriptionId: sub.id },
  });

  if (!subscription) {
    // Subscription doesn't exist in our DB; silently ignore.
    return;
  }

  // Set status to 'canceled' so getEntitlements falls back to free
  await db.subscription.update({
    where: { id: subscription.id },
    data: {
      status: 'canceled',
    },
  });
}

/**
 * Handle invoice.payment_failed: track retry attempt.
 * Per HARD RULE 2: failed payment must NEVER delete data, only downgrade to free.
 * Stripe retry logic (automatic retries over 14 days, max 3 attempts) is handled by Stripe itself.
 * On payment_failed, we update a status field to track the failure; only after retry exhaustion
 * (tracked via Stripe's invoice.payment_action_required or a subsequent event) do we downgrade.
 * For now, this is a state machine entry point: set status to 'past_due' on first failure.
 * Real retry scheduling (T-30, cron refresh to check Stripe invoice status) is a follow-up task.
 *
 * NEVER delete any Subscription row, EvidenceItem, or user data.
 */
async function handleInvoicePaymentFailed(invoice: Stripe.Invoice) {
  const invoiceSubscription = (invoice as any).subscription;
  if (!invoiceSubscription || typeof invoiceSubscription !== 'string') {
    // Not a subscription invoice; ignore
    return;
  }

  // Find the subscription by stripeSubscriptionId
  const subscription = await db.subscription.findFirst({
    where: { stripeSubscriptionId: invoiceSubscription },
  });

  if (!subscription) {
    // Subscription doesn't exist in our DB; silently ignore.
    return;
  }

  // Update status to 'past_due' to indicate payment failure
  // This is part of the state machine: payment_failed → 'past_due'
  // The subscription row remains; no data is deleted.
  // Follow-up (T-30): implement a cron that checks Stripe's retry status
  // and downgrades to 'free' only after retry exhaustion (3 attempts / 14 days).
  await db.subscription.update({
    where: { id: subscription.id },
    data: {
      status: 'past_due',
    },
  });
}
