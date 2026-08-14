// Gate: seniority
//
// Compares the listing's seniority level (JobListing.seniority — a free-form
// string set by whichever source connector produced the listing) against the
// user's declared acceptable seniority levels. Silent or unparseable on
// either side -> 'unknown'.
//
// Declaration convention (EligibilityDeclaration.type === 'seniority'):
//   value is a comma-separated list of acceptable levels, e.g. "mid,senior".
import type { EligibilityDeclaration, EvidenceItem } from '@prisma/client';
import type { GateListing, GateEvalResult } from '../index';

// Recognized seniority vocabulary. A listing.seniority value outside this
// set is treated as unparseable, not guessed at.
const RECOGNIZED_LEVELS = [
  'intern',
  'entry',
  'junior',
  'mid',
  'senior',
  'staff',
  'principal',
  'lead',
  'director',
  'executive',
];

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function evaluateSeniority(
  listing: GateListing,
  declarations: EligibilityDeclaration[],
  _evidence: EvidenceItem[]
): GateEvalResult {
  if (!listing.seniority) {
    return {
      result: 'unknown',
      reason:
        'This listing does not specify a seniority level, so we cannot confirm it matches your preference. Missing from the listing.',
      evidenceRefs: [],
    };
  }

  const listingLevel = normalize(listing.seniority);

  if (!RECOGNIZED_LEVELS.includes(listingLevel)) {
    return {
      result: 'unknown',
      reason: `This listing's seniority value ("${listing.seniority}") is not one we can parse into a recognized level, so we cannot confirm it matches your preference. Missing from the listing.`,
      evidenceRefs: [],
    };
  }

  const declaration = declarations.find((d) => d.type === 'seniority');

  if (!declaration) {
    return {
      result: 'unknown',
      reason: 'You have not declared which seniority levels you will accept. Missing from your profile.',
      evidenceRefs: [],
    };
  }

  const accepted = declaration.value.split(',').map(normalize).filter(Boolean);

  if (accepted.includes(listingLevel)) {
    return {
      result: 'pass',
      reason: `This listing's seniority level (${listing.seniority}) is one you declared accepting.`,
      evidenceRefs: [declaration.id],
    };
  }

  return {
    result: 'fail',
    reason: `This listing's seniority level (${listing.seniority}) is not among the levels you declared accepting (${declaration.value}).`,
    evidenceRefs: [declaration.id],
  };
}
