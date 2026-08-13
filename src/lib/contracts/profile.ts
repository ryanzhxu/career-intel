// Zod contracts for the profile API area: api/profile, api/profile/intake
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
import { z } from 'zod';
import { EVIDENCE_KINDS, DECLARATION_TYPES } from '../types';

// POST /api/profile — create or update the user's profile.
export const ProfileRequestSchema = z.object({
  headline: z.string().optional(),
  yearsExperience: z.number().int().nonnegative().optional(),
  currentLocation: z.string().optional(),
  currencyPreference: z.string().optional(),
});
export type ProfileRequest = z.infer<typeof ProfileRequestSchema>;

export const ProfileResponseSchema = z.object({
  id: z.string(),
  headline: z.string().nullable(),
  yearsExperience: z.number().int().nullable(),
  currentLocation: z.string().nullable(),
  currencyPreference: z.string().nullable(),
});
export type ProfileResponse = z.infer<typeof ProfileResponseSchema>;

// POST /api/profile/intake — bulk submission of evidence items and eligibility
// declarations. Every claim here becomes an EvidenceItem or EligibilityDeclaration
// the user has confirmed; nothing downstream may assert a qualification that
// did not come through this path.
const evidenceItemInputSchema = z.object({
  kind: z.enum(EVIDENCE_KINDS),
  text: z.string().min(1),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  verifiedByUser: z.boolean().default(false),
  sourceNote: z.string().optional(),
});

const eligibilityDeclarationInputSchema = z.object({
  type: z.enum(DECLARATION_TYPES),
  value: z.string(),
  evidenceItemId: z.string().optional(),
});

export const ProfileIntakeRequestSchema = z.object({
  evidenceItems: z.array(evidenceItemInputSchema).default([]),
  eligibilityDeclarations: z.array(eligibilityDeclarationInputSchema).default([]),
});
export type ProfileIntakeRequest = z.infer<typeof ProfileIntakeRequestSchema>;

export const ProfileIntakeResponseSchema = z.object({
  evidenceItemsCreated: z.number().int().nonnegative(),
  eligibilityDeclarationsCreated: z.number().int().nonnegative(),
});
export type ProfileIntakeResponse = z.infer<typeof ProfileIntakeResponseSchema>;
