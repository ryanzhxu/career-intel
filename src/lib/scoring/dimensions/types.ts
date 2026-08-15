// Shared types and tiny helpers for the eight dimension scorers.
//
// Every dimension scorer is a pure function: (DimensionInput) => DimensionResult.
// `value` is 0-100 and is meaningful ONLY within its own dimension — never
// compare a skills_overlap value to a recency value, and never combine two
// DimensionResults into one number. See src/lib/scoring/index.ts for the
// hard rule this whole module exists to enforce (no blended score, ever).
import type {
  EligibilityDeclaration,
  EvidenceItem,
  JobListing,
  CompensationRecord,
} from '@prisma/client';
import type { Confidence, ScoreBasis } from '@/lib/types';

// JobListing has no back-relation loaded by default; every dimension that
// needs compensation gets it via this optional array, exactly like
// GateListing in src/lib/gates/index.ts. The caller is responsible for
// fetching/including it.
export type ScoringListing = JobListing & { compensationRecords?: CompensationRecord[] };

export interface DimensionInput {
  listing: ScoringListing;
  declarations: EligibilityDeclaration[];
  evidence: EvidenceItem[];
}

export interface DimensionResult {
  dimension: string;
  // 0-100, meaningful ONLY within this dimension.
  value: number;
  confidence: Confidence;
  basis: ScoreBasis;
  explanation: string;
}

// The eight dimensions this product scores. This is the single list every
// other file (scoreAll's iteration order, rankListings' validation) is
// built from — one place, not eight independently-typed strings.
export const DIMENSION_NAMES = [
  'skills_overlap',
  'seniority_fit',
  'compensation_fit',
  'location_fit',
  'industry_fit',
  'company_stage_fit',
  'recency',
  'evidence_strength',
] as const;
export type DimensionName = (typeof DIMENSION_NAMES)[number];

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

// Deliberately dumb, case-insensitive substring containment — not NLP, not
// fuzzy matching. Used only by dimensions whose basis is 'inferred' because
// there is no structured field to read the signal from. Keeping it dumb
// keeps the "this is a heuristic, not a fact" framing honest.
export function containsPhrase(haystack: string, needle: string): boolean {
  const n = needle.trim().toLowerCase();
  if (!n) return false;
  return haystack.toLowerCase().includes(n);
}
