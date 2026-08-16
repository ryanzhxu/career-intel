// Zod contracts for the corridor API area: api/corridor
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
import { z } from 'zod';
import { CORRIDOR_STATUSES } from '../types';

// GET /api/corridor — immigration/tax corridor lookup between two countries.
export const CorridorRequestSchema = z.object({
  originCountry: z.string(),
  destinationCountry: z.string(),
});
export type CorridorRequest = z.infer<typeof CorridorRequestSchema>;

const corridorRouteSchema = z.object({
  routeName: z.string(),
  summary: z.string(),
  requirementsText: z.string(),
  sourceUrl: z.string(),
  // Nullable: CorridorRoute.sourcePublishedAt is a nullable DB column (see
  // DECISIONS.md / T-15) representing "no publish date was visible on the
  // source page" — a real, honest state, not an error. A route handler must
  // never coerce this to '' or any other placeholder to satisfy a stricter
  // type; that would silently fabricate certainty this app doesn't have.
  sourcePublishedAt: z.string().nullable(),
  effectiveFrom: z.string(),
  effectiveTo: z.string().nullable(),
});

export const CorridorResponseSchema = z.object({
  originCountry: z.string(),
  destinationCountry: z.string(),
  status: z.enum(CORRIDOR_STATUSES),
  lastReviewedAt: z.string(),
  reviewerName: z.string(),
  routes: z.array(corridorRouteSchema),
});
export type CorridorResponse = z.infer<typeof CorridorResponseSchema>;
