// Factor scoring — T-16.
//
// HARD RULE: nothing in this module returns a single blended/combined/
// overall/total score. scoreAll always returns exactly 8 rows, one per
// dimension — a dimension with no data is still a row, with basis: 'absent'.
// That is the whole point: the user sees what we do not know, instead of a
// single number that hides how it was computed (see PROJECT_SPEC.md
// "no single blended match percentage anywhere", AGENTS.md safety
// boundaries). rankListings orders by exactly one caller-named dimension and
// throws on an unrecognized name; it has no default sortBy, because picking
// one for the caller would itself be a silent blend.
//
// Gates (src/lib/gates) already ran before this module is ever called — this
// file does not re-evaluate gates or fold a gate result into a score.
import type { FactorScore, PrismaClient } from '@prisma/client';
import type { DimensionInput, DimensionResult, DimensionName } from './dimensions/types';
import { DIMENSION_NAMES } from './dimensions/types';
import { scoreSkillsOverlap } from './dimensions/skills_overlap';
import { scoreSeniorityFit } from './dimensions/seniority_fit';
import { scoreCompensationFit } from './dimensions/compensation_fit';
import { scoreLocationFit } from './dimensions/location_fit';
import { scoreIndustryFit } from './dimensions/industry_fit';
import { scoreCompanyStageFit } from './dimensions/company_stage_fit';
import { scoreRecency } from './dimensions/recency';
import { scoreEvidenceStrength } from './dimensions/evidence_strength';

export type { DimensionInput, DimensionResult, DimensionName };
export { DIMENSION_NAMES };

// One row of scoreAll's output. Same shape as FactorScore minus the DB-only
// id/assessmentId/timestamps — this is what persistScores turns into rows.
export type FactorScoreInput = DimensionResult;

// Order here is DIMENSION_NAMES order — keep the two in sync by construction
// rather than by convention: SCORERS.length must always equal 8, and each
// scorer must set `dimension` to its own DIMENSION_NAMES entry.
const SCORERS: Array<(input: DimensionInput) => DimensionResult> = [
  scoreSkillsOverlap,
  scoreSeniorityFit,
  scoreCompensationFit,
  scoreLocationFit,
  scoreIndustryFit,
  scoreCompanyStageFit,
  scoreRecency,
  scoreEvidenceStrength,
];

/**
 * Computes all eight factor-score dimensions for one (listing, user) pair.
 * ALWAYS returns exactly 8 rows, one per dimension in DIMENSION_NAMES order
 * — never fewer, never a 9th "total"/"overall" row. A dimension with no
 * usable data is still a row, with basis: 'absent'.
 */
export function scoreAll(input: DimensionInput): FactorScoreInput[] {
  return SCORERS.map((score) => score(input));
}

/**
 * Writes one FactorScore row per dimension score, tied to an
 * OpportunityAssessment. Like GateEvaluation, FactorScore has no tenantId
 * column of its own (prisma/schema.prisma) — it is scoped indirectly through
 * assessmentId, which the caller must already have resolved for the correct
 * tenant via requireTenant() before calling this.
 */
export async function persistScores(
  db: PrismaClient,
  assessmentId: string,
  scores: FactorScoreInput[]
): Promise<FactorScore[]> {
  const rows: FactorScore[] = [];
  for (const score of scores) {
    const row = await db.factorScore.create({
      data: {
        assessmentId,
        dimension: score.dimension,
        value: score.value,
        confidence: score.confidence,
        basis: score.basis,
        explanation: score.explanation,
      },
    });
    rows.push(row);
  }
  return rows;
}

export type RankDirection = 'asc' | 'desc';

export interface RankableByDimension {
  scores: Array<Pick<DimensionResult, 'dimension' | 'value'>>;
}

/**
 * Orders a list of scored items by exactly ONE dimension the caller names
 * explicitly. There is no default sortBy: a caller must choose a dimension,
 * because picking one for them would be exactly the kind of silent blending
 * this product refuses to do. Throws if sortBy is not one of the 8
 * dimension names — an unrecognized or "total"-style name is a bug at the
 * call site, not something to silently fall back from.
 *
 * Does not mutate the input array. An item missing the named dimension
 * (e.g. it was filtered down to only its 'absent' rows before calling this)
 * sorts after every item that has a real value, in both directions — a
 * missing factor never silently outranks a real one.
 */
export function rankListings<T extends RankableByDimension>(
  assessments: T[],
  sortBy: string,
  direction: RankDirection
): T[] {
  if (!(DIMENSION_NAMES as readonly string[]).includes(sortBy)) {
    throw new Error(
      `rankListings: "${sortBy}" is not a valid dimension name. Must be one of: ${DIMENSION_NAMES.join(', ')}. There is no default — callers must choose a single named dimension.`
    );
  }

  const valueOf = (item: T): number | null => {
    const row = item.scores.find((s) => s.dimension === sortBy);
    return row ? row.value : null;
  };

  const sign = direction === 'asc' ? 1 : -1;

  return [...assessments].sort((a, b) => {
    const va = valueOf(a);
    const vb = valueOf(b);
    if (va === null && vb === null) return 0;
    if (va === null) return 1;
    if (vb === null) return -1;
    return (va - vb) * sign;
  });
}
