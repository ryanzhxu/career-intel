// Zod contracts for the assessment API area: api/assessment/[id]
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
import { z } from 'zod';
import {
  GATE_RESULTS,
  OVERALL_GATE_STATUSES,
  CONFIDENCES,
  SCORE_BASES,
} from '../types';

// GET /api/assessment/[id]
export const AssessmentRequestSchema = z.object({
  id: z.string(),
});
export type AssessmentRequest = z.infer<typeof AssessmentRequestSchema>;

const gateEvaluationSchema = z.object({
  gateRuleKey: z.string(),
  result: z.enum(GATE_RESULTS),
  reason: z.string(),
  evidenceRefs: z.unknown().nullable(),
});

const factorScoreSchema = z.object({
  dimension: z.string(),
  value: z.number(),
  confidence: z.enum(CONFIDENCES),
  basis: z.enum(SCORE_BASES),
  explanation: z.string().nullable(),
});

export const AssessmentResponseSchema = z.object({
  id: z.string(),
  jobListingId: z.string(),
  searchRunId: z.string(),
  overallGateStatus: z.enum(OVERALL_GATE_STATUSES),
  gateEvaluations: z.array(gateEvaluationSchema),
  factorScores: z.array(factorScoreSchema),
  createdAt: z.string(),
});
export type AssessmentResponse = z.infer<typeof AssessmentResponseSchema>;
