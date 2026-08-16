// Zod contracts for the listings API area: api/listings, api/listings/[id]
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
import { z } from 'zod';

// GET /api/listings — filtered/paginated listing search.
export const ListingsRequestSchema = z.object({
  searchRunId: z.string().optional(),
  countryCode: z.string().optional(),
  employmentType: z.string().optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().max(100).default(20),
});
export type ListingsRequest = z.infer<typeof ListingsRequestSchema>;

const listingSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  companyName: z.string(),
  locationText: z.string().nullable(),
  countryCode: z.string().nullable(),
  postedAt: z.string().nullable(),
  lastSeenAt: z.string(),
  // True when title/companyName (and, on the detail response,
  // descriptionText/applyUrl) have been replaced with a placeholder because
  // this is an exceptional match the caller's plan doesn't unlock. Real data
  // is never sent to a client that isn't entitled to see it — masking never
  // happens only in the UI. See CONTRACT-CHANGES.md.
  masked: z.boolean(),
});

export const ListingsResponseSchema = z.object({
  items: z.array(listingSummarySchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});
export type ListingsResponse = z.infer<typeof ListingsResponseSchema>;

// GET /api/listings/[id] — single listing detail.
export const ListingRequestSchema = z.object({
  id: z.string(),
});
export type ListingRequest = z.infer<typeof ListingRequestSchema>;

export const ListingResponseSchema = listingSummarySchema.extend({
  descriptionText: z.string().nullable(),
  applyUrl: z.string().nullable(),
  closedAt: z.string().nullable(),
});
export type ListingResponse = z.infer<typeof ListingResponseSchema>;
