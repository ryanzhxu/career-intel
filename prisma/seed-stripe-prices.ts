import Stripe from 'stripe';
import { PrismaClient } from '@prisma/client';

/**
 * Seed script to create Stripe Products and Prices, then update the database.
 *
 * This script:
 * 1. Checks if STRIPE_SECRET_KEY is set. If not, logs a message and exits cleanly.
 * 2. If a real key is provided, creates Stripe Products/Prices and updates Price.stripePriceId.
 *
 * This allows the script to work correctly whether a real Stripe key exists or not.
 */
export async function seedStripePrices(prisma: PrismaClient) {
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

  if (!stripeSecretKey) {
    console.log(
      '[stripe-prices] STRIPE_SECRET_KEY not set. Skipping Stripe product/price creation.'
    );
    console.log(
      'To create real Stripe products/prices, set STRIPE_SECRET_KEY and re-run this script.'
    );
    return;
  }

  console.log('[stripe-prices] Creating Stripe products and prices...');

  const stripe = new Stripe(stripeSecretKey);

  // Fetch all plans and prices from the database
  const plans = await prisma.plan.findMany({
    include: {
      prices: true,
    },
  });

  if (plans.length === 0) {
    console.log('[stripe-prices] No plans found in the database.');
    return;
  }

  // For each plan, create a Stripe Product
  for (const plan of plans) {
    console.log(`[stripe-prices] Processing plan: ${plan.key}`);

    // Create or retrieve the Stripe Product
    // We'll use the plan key as the product ID so it's idempotent
    const productId = `plan_${plan.key}`;

    let stripeProduct: Stripe.Product;

    try {
      // Try to retrieve the product first
      stripeProduct = await stripe.products.retrieve(productId);
      console.log(
        `[stripe-prices]   Product already exists: ${stripeProduct.id}`
      );
    } catch (err) {
      // Product doesn't exist, create it
      if (err instanceof Stripe.errors.StripeInvalidRequestError && err.statusCode === 404) {
        stripeProduct = await stripe.products.create({
          id: productId,
          name: plan.displayName,
          type: 'service',
          active: true,
          metadata: {
            planKey: plan.key,
          },
        });
        console.log(
          `[stripe-prices]   Created product: ${stripeProduct.id}`
        );
      } else {
        throw err;
      }
    }

    // For each price in this plan, create a Stripe Price
    for (const price of plan.prices) {
      if (price.stripePriceId) {
        console.log(
          `[stripe-prices]     Price ${price.term} already has stripePriceId: ${price.stripePriceId}`
        );
        continue;
      }

      console.log(`[stripe-prices]     Creating price for term: ${price.term}`);

      // Determine the billing interval based on the term
      // For one_time, we use a one-time payment
      let stripePriceData: Stripe.PriceCreateParams;

      if (price.term === 'one_time') {
        stripePriceData = {
          product: stripeProduct.id,
          unit_amount: price.amountCents,
          currency: price.currency,
          metadata: {
            term: price.term,
          },
        } as Stripe.PriceCreateParams;
      } else {
        const intervalMap: Record<string, string> = {
          week: 'week',
          month: 'month',
          six_month: 'month', // Stripe doesn't have "six_month"; use interval_count instead
          year: 'year',
        };

        const interval = intervalMap[price.term] as 'week' | 'month' | 'year';

        stripePriceData = {
          product: stripeProduct.id,
          unit_amount: price.amountCents,
          currency: price.currency,
          recurring: {
            interval,
            interval_count: price.term === 'six_month' ? 6 : 1,
            usage_type: 'licensed',
          },
          metadata: {
            term: price.term,
          },
        } as Stripe.PriceCreateParams;
      }

      const stripePrice = await stripe.prices.create(stripePriceData);
      console.log(
        `[stripe-prices]     Created Stripe price: ${stripePrice.id}`
      );

      // Update the database with the Stripe price ID
      await prisma.price.update({
        where: { id: price.id },
        data: {
          stripePriceId: stripePrice.id,
        },
      });
      console.log(
        `[stripe-prices]     Updated database Price.stripePriceId: ${stripePrice.id}`
      );
    }
  }

  console.log('[stripe-prices] Stripe product/price seeding complete.');
}
