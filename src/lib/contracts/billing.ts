// Zod contracts for the billing API area: api/billing/checkout, api/billing/portal
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
// api/webhooks/stripe is deliberately not covered here — it verifies a Stripe
// signature over a raw request body, not a parsed JSON schema.
import { z } from 'zod';
import { PLAN_KEYS, PRICE_TERMS } from '../types';

// POST /api/billing/checkout — start a Stripe Checkout session for a plan/term.
export const BillingCheckoutRequestSchema = z.object({
  planKey: z.enum(PLAN_KEYS),
  term: z.enum(PRICE_TERMS),
});
export type BillingCheckoutRequest = z.infer<typeof BillingCheckoutRequestSchema>;

export const BillingCheckoutResponseSchema = z.object({
  checkoutUrl: z.string(),
});
export type BillingCheckoutResponse = z.infer<typeof BillingCheckoutResponseSchema>;

// POST /api/billing/portal — open a Stripe billing portal session for the tenant.
export const BillingPortalRequestSchema = z.object({});
export type BillingPortalRequest = z.infer<typeof BillingPortalRequestSchema>;

export const BillingPortalResponseSchema = z.object({
  portalUrl: z.string(),
});
export type BillingPortalResponse = z.infer<typeof BillingPortalResponseSchema>;

// Primary export for this API area, per the file-naming convention used across
// src/lib/contracts/ — aliases the checkout schemas, the main entry point for billing.
export const BillingRequestSchema = BillingCheckoutRequestSchema;
export type BillingRequest = BillingCheckoutRequest;
export const BillingResponseSchema = BillingCheckoutResponseSchema;
export type BillingResponse = BillingCheckoutResponse;
