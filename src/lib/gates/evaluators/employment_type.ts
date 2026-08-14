// Gate: employment_type
//
// Compares the listing's employment type (JobListing.employmentType — a
// free-form string set by whichever source connector produced the listing,
// e.g. "permanent", "contract", "part-time") against the user's declared
// acceptable employment types. Silent on either side -> 'unknown'.
//
// Declaration convention (EligibilityDeclaration.type === 'employmentType'):
//   value is a comma-separated list of acceptable types, e.g. "permanent,contract".
import type { EligibilityDeclaration, EvidenceItem } from '@prisma/client';
import type { GateListing, GateEvalResult } from '../index';

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function evaluateEmploymentType(
  listing: GateListing,
  declarations: EligibilityDeclaration[],
  _evidence: EvidenceItem[]
): GateEvalResult {
  if (!listing.employmentType) {
    return {
      result: 'unknown',
      reason:
        'This listing does not specify an employment type (permanent, contract, part-time, etc.), so we cannot confirm it matches your preference. Missing from the listing.',
      evidenceRefs: [],
    };
  }

  const declaration = declarations.find((d) => d.type === 'employmentType');

  if (!declaration) {
    return {
      result: 'unknown',
      reason: 'You have not declared which employment types you will accept. Missing from your profile.',
      evidenceRefs: [],
    };
  }

  const accepted = declaration.value.split(',').map(normalize).filter(Boolean);
  const listingType = normalize(listing.employmentType);

  if (accepted.includes(listingType)) {
    return {
      result: 'pass',
      reason: `This listing's employment type (${listing.employmentType}) is one you declared accepting.`,
      evidenceRefs: [declaration.id],
    };
  }

  return {
    result: 'fail',
    reason: `This listing's employment type (${listing.employmentType}) is not among the types you declared accepting (${declaration.value}).`,
    evidenceRefs: [declaration.id],
  };
}
