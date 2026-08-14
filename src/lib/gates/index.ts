// Eligibility gate engine — T-14.
//
// This is the single most important behavior in the codebase: hard
// eligibility gates run BEFORE any similarity/fit scoring (see
// PROJECT_SPEC.md "Eligibility-first principle"). A gate result is
// 'pass' | 'fail' | 'unknown' (src/lib/types.ts, frozen). 'unknown' is a
// first-class result — it is never coerced to 'pass' or 'fail' anywhere in
// this module or in the evaluators it composes.
//
// This file intentionally exports nothing that blends a gate result into a
// numeric score. Scoring is a separate task (T-16, FactorScore).
import type {
  EligibilityDeclaration,
  EvidenceItem,
  JobListing,
  CompensationRecord,
  PrismaClient,
  GateEvaluation as GateEvaluationRow,
} from '@prisma/client';
import type { GateResult, OverallGateStatus } from '@/lib/types';

import { evaluateWorkAuthorization } from './evaluators/work_authorization';
import { evaluateLicense } from './evaluators/license';
import { evaluateLanguage } from './evaluators/language';
import { evaluateLocation } from './evaluators/location';
import { evaluateSalaryFloor } from './evaluators/salary_floor';
import { evaluateEmploymentType } from './evaluators/employment_type';
import { evaluateSeniority } from './evaluators/seniority';

/**
 * Listing shape every evaluator receives. JobListing has no structured
 * sponsorship/license/language field — evaluators that need those signals
 * read them out of `descriptionText`. Compensation is the one exception:
 * per the T-14 brief, the salary_floor evaluator must not parse or estimate
 * pay from free text, so it accepts a `compensationRecords` array shaped
 * exactly like Prisma's `CompensationRecord` model (the caller is
 * responsible for fetching/including it; this module does no parsing).
 */
export type GateListing = JobListing & { compensationRecords?: CompensationRecord[] };

export interface GateEvalResult {
  result: GateResult;
  reason: string;
  evidenceRefs: string[];
}

export type GateEvaluator = (
  listing: GateListing,
  declarations: EligibilityDeclaration[],
  evidence: EvidenceItem[]
) => GateEvalResult;

// gateRuleKey here must match GateRule.key rows seeded by
// prisma/seed-gate-rules.ts.
const EVALUATORS: Record<string, GateEvaluator> = {
  work_authorization: evaluateWorkAuthorization,
  license: evaluateLicense,
  language: evaluateLanguage,
  location: evaluateLocation,
  salary_floor: evaluateSalaryFloor,
  employment_type: evaluateEmploymentType,
  seniority: evaluateSeniority,
};

export interface NamedGateEvaluation extends GateEvalResult {
  gateRuleKey: string;
}

export function evaluateAll(
  listing: GateListing,
  declarations: EligibilityDeclaration[],
  evidence: EvidenceItem[]
): { evaluations: NamedGateEvaluation[]; overallGateStatus: OverallGateStatus } {
  const evaluations: NamedGateEvaluation[] = Object.entries(EVALUATORS).map(
    ([gateRuleKey, evaluate]) => ({
      gateRuleKey,
      ...evaluate(listing, declarations, evidence),
    })
  );

  // Precedence: fail > unknown > pass. This is the ONLY place
  // overallGateStatus is derived, and the order below is the whole rule:
  //   - ANY gate 'fail'    -> 'blocked'
  //   - else ANY 'unknown' -> 'needs-review'
  //   - else               -> 'eligible' (requires ALL SEVEN gates to be 'pass')
  // Nothing here ever maps 'unknown' into 'pass' or 'fail'.
  const hasFail = evaluations.some((e) => e.result === 'fail');
  const hasUnknown = evaluations.some((e) => e.result === 'unknown');
  const overallGateStatus: OverallGateStatus = hasFail
    ? 'blocked'
    : hasUnknown
      ? 'needs-review'
      : 'eligible';

  return { evaluations, overallGateStatus };
}

/** Writes one GateEvaluation row per evaluation, tied to an OpportunityAssessment.
 * GateEvaluation has no tenantId column of its own (see prisma/schema.prisma) —
 * it is scoped indirectly through assessmentId, which the caller must already
 * have resolved for the correct tenant via requireTenant(). */
export async function persistEvaluations(
  db: PrismaClient,
  assessmentId: string,
  evaluations: NamedGateEvaluation[]
): Promise<GateEvaluationRow[]> {
  const rows: GateEvaluationRow[] = [];
  for (const evaluation of evaluations) {
    const row = await db.gateEvaluation.create({
      data: {
        assessmentId,
        gateRuleKey: evaluation.gateRuleKey,
        result: evaluation.result,
        reason: evaluation.reason,
        evidenceRefs: evaluation.evidenceRefs,
      },
    });
    rows.push(row);
  }
  return rows;
}
