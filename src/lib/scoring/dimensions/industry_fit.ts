// Dimension: industry_fit
//
// value is 0-100 and is meaningful ONLY within this dimension.
//
// There is currently no user-side data source for this dimension at all:
// src/lib/types.ts's DECLARATION_TYPES does not include an industry
// preference, so a user has no way to declare one, and JobListing
// (prisma/schema.prisma) has no structured industry field either. With no
// declared preference to compare against, "fit" cannot be computed even if
// the listing had industry text — there is nothing on the profile side to
// compare it to. Per the hard rule against inventing a user fact, this
// dimension is always 'absent' until a future task adds an industry
// declaration type and/or a structured field to score against. It is still
// returned as one of the 8 rows every time — that is the point: the user
// sees what we do not (yet) know, not a guessed number.
import type { DimensionInput, DimensionResult } from './types';

export function scoreIndustryFit(_input: DimensionInput): DimensionResult {
  return {
    dimension: 'industry_fit',
    value: 0,
    confidence: 'low',
    basis: 'absent',
    explanation:
      'Industry preference is not a declaration type this product collects, and this listing has no structured industry field. Missing on both sides — nothing to compare.',
  };
}
