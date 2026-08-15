// Dimension: company_stage_fit
//
// value is 0-100 and is meaningful ONLY within this dimension.
//
// Same structural gap as industry_fit: src/lib/types.ts's DECLARATION_TYPES
// has no company-stage/size preference, and JobListing (prisma/schema.prisma)
// carries only companyName — no stage, size, or funding field. There is
// nothing on the profile side to compare against, so this dimension is
// always 'absent' until a future task adds both a declaration type and a
// structured field. It is still returned as one of the 8 rows every time —
// an absent dimension is the honest answer, not a guessed number.
import type { DimensionInput, DimensionResult } from './types';

export function scoreCompanyStageFit(_input: DimensionInput): DimensionResult {
  return {
    dimension: 'company_stage_fit',
    value: 0,
    confidence: 'low',
    basis: 'absent',
    explanation:
      'Company-stage preference is not a declaration type this product collects, and this listing has no structured company-stage/size field. Missing on both sides — nothing to compare.',
  };
}
