// Zod contracts for the tracker API area: api/tracker
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
import { z } from 'zod';

// POST /api/tracker — create or update a tracked opportunity.
export const TrackerRequestSchema = z.object({
  jobListingId: z.string(),
  status: z.string().default('Discovered'),
  userNotes: z.string().optional(),
  followUpDate: z.string().datetime().optional(),
});
export type TrackerRequest = z.infer<typeof TrackerRequestSchema>;

export const TrackerResponseSchema = z.object({
  id: z.string(),
  jobListingId: z.string(),
  status: z.string(),
  userNotes: z.string().nullable(),
  followUpDate: z.string().nullable(),
  updatedByUserAt: z.string().nullable(),
});
export type TrackerResponse = z.infer<typeof TrackerResponseSchema>;
