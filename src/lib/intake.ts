/**
 * Adaptive intake flow: pure functions for deriving declarations and summarizing inferences.
 * No DB access — all functions are deterministic and testable.
 */

import type { EvidenceKind, DeclarationType } from './types';
import {
  encodeWorkAuth,
  encodeSalaryFloor,
  encodeLocationLimit,
  encodeList,
  normalizeWorkAuthStatus,
} from './declarations';

/**
 * User's complete answers across the six-step intake flow.
 * Step 1: Current situation
 * Step 2: Goal (which branches the rest)
 * Step 3: Role and seniority
 * Step 4: Hard constraints
 * Step 5: Evidence items
 * Step 6: Review and confirm
 */
export interface IntakeAnswers {
  // Step 1: Current situation
  currentCountry: string; // ISO country code
  currentRole: string; // free text
  yearsExperience: number; // 0+

  // Step 2: Goal (branches the flow)
  goal: 'local_search' | 'open_to_relocation' | 'relocation_only';
  originCountry?: string; // required if goal !== 'local_search'
  targetCountries?: string[]; // up to 3 countries, only if goal !== 'local_search'

  // Step 3: Role and seniority
  targetRoleFamily: string; // free text (e.g., "Software Engineer", "Product Manager")
  targetSeniority: string; // free text (e.g., "Senior", "Staff", "Lead")

  // Step 4: Hard constraints
  workAuthorizationPerCountry?: Record<string, string>; // country -> auth requirement (e.g., { "US": "visa sponsorship", "DE": "any" })
  languages?: string[]; // language names and levels (e.g., ["English (fluent)", "Spanish (conversational)"])
  salaryFloor?: number; // minimum acceptable salary
  salaryCurrency?: string; // ISO currency code
  employmentTypes?: string[]; // e.g., ["full-time", "contract"]
  locationLimits?: string[]; // list of countries/regions where user will work

  // Step 5: Evidence items
  evidenceItems?: Array<{
    kind: EvidenceKind;
    text: string;
    startDate?: string; // ISO datetime string
    endDate?: string; // ISO datetime string
  }>;
}

/**
 * Eligibility declaration with provenance information for display in review step.
 * The review step will show derivedFrom so the user knows where this came from.
 */
export interface EligibilityDeclarationWithProvenance {
  type: DeclarationType;
  value: string;
  evidenceItemId?: string;
  derivedFrom: string; // which answer field this came from, for review display
}

/**
 * Derive eligibility declarations from the user's answers.
 * Every declaration includes a derivedFrom field for review-step provenance.
 * Returns declarations only for answers the user explicitly provided.
 * Never invent a fact the user has not stated.
 */
export function deriveDeclarations(
  answers: IntakeAnswers
): EligibilityDeclarationWithProvenance[] {
  const declarations: EligibilityDeclarationWithProvenance[] = [];

  // Work authorization (per country if provided)
  if (answers.workAuthorizationPerCountry && Object.keys(answers.workAuthorizationPerCountry).length > 0) {
    for (const [country, auth] of Object.entries(answers.workAuthorizationPerCountry)) {
      if (!auth) continue;
      const status = normalizeWorkAuthStatus(auth);
      // An unrecognized answer is NOT a declaration. Writing a guess here
      // would let a gate report on a fact the user never actually stated.
      if (!status) continue;
      declarations.push({
        type: 'workAuth',
        value: encodeWorkAuth({ countryCode: country, status }),
        derivedFrom: 'workAuthorizationPerCountry',
      });
    }
  }

  // Languages
  if (answers.languages && answers.languages.length > 0) {
    declarations.push({
      type: 'language',
      value: encodeList(answers.languages),
      derivedFrom: 'languages',
    });
  }

  // Salary floor
  if (answers.salaryFloor !== undefined && answers.salaryFloor !== null) {
    const currency = answers.salaryCurrency || 'USD';
    declarations.push({
      type: 'salaryFloor',
      value: encodeSalaryFloor({
        amount: answers.salaryFloor,
        currency,
        period: 'year',
      }),
      derivedFrom: 'salaryFloor',
    });
  }

  // Employment types
  if (answers.employmentTypes && answers.employmentTypes.length > 0) {
    declarations.push({
      type: 'employmentType',
      value: encodeList(answers.employmentTypes),
      derivedFrom: 'employmentTypes',
    });
  }

  // Target seniority
  if (answers.targetSeniority) {
    declarations.push({
      type: 'seniority',
      value: answers.targetSeniority,
      derivedFrom: 'targetSeniority',
    });
  }

  // Location limits (where user will work)
  if (answers.locationLimits && answers.locationLimits.length > 0) {
    declarations.push({
      type: 'locationLimit',
      value: encodeLocationLimit({
        allowedArrangements: ['remote', 'hybrid', 'onsite'],
        allowedCountries: answers.locationLimits,
      }),
      derivedFrom: 'locationLimits',
    });
  }

  return declarations;
}

/**
 * Summarize any inferences the system made based on the answers.
 * Per the hard rule: never infer facts the user hasn't stated.
 * This returns an empty array by design — we do not infer user facts.
 * If we did infer anything (in future), each inference would have:
 * - field: the EligibilityDeclaration type this applies to
 * - inferredValue: what the system concluded
 * - basis: why (e.g., "inferred from currentRole")
 * - editable: always true (user can change before confirm)
 */
export function summarizeInferences(
  _answers: IntakeAnswers
): Array<{ field: DeclarationType; inferredValue: string; basis: string; editable: true }> {
  // We do not infer user facts. Every declaration comes from explicit user input.
  // If a future task needs to infer (e.g., "this role family typically requires X seniority"),
  // add it here with full provenance and set editable: true always.
  return [];
}

/**
 * Check if the intake flow should ask destination-country questions.
 * Returns false for local_search (user stays in current country).
 * Returns true for open_to_relocation and relocation_only.
 */
export function shouldAskDestinationCountries(goal: IntakeAnswers['goal']): boolean {
  return goal !== 'local_search';
}

/**
 * Validate that all required fields are present based on the goal.
 * Used before persisting to catch incomplete submissions.
 */
export function validateIntakeAnswers(answers: IntakeAnswers): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // Step 1
  if (!answers.currentCountry) errors.push('currentCountry is required');
  if (!answers.currentRole) errors.push('currentRole is required');
  if (answers.yearsExperience === undefined || answers.yearsExperience === null) {
    errors.push('yearsExperience is required');
  }

  // Step 2
  if (!answers.goal) errors.push('goal is required');
  if (answers.goal && answers.goal !== 'local_search') {
    if (!answers.originCountry) errors.push('originCountry is required when goal is not local_search');
    if (!answers.targetCountries || answers.targetCountries.length === 0) {
      errors.push('targetCountries is required when goal is not local_search');
    }
  }

  // Step 3
  if (!answers.targetRoleFamily) errors.push('targetRoleFamily is required');
  if (!answers.targetSeniority) errors.push('targetSeniority is required');

  // Step 4 - at least one constraint is good practice but not strictly required
  // (user might want open-ended search)

  // Step 5 - evidence is optional but good practice

  return { valid: errors.length === 0, errors };
}
