// Gate: license
//
// Matches a required professional license (parsed from descriptionText —
// JobListing has no structured license field) against the user's declared
// licenses. If the listing never mentions a license requirement, the result
// is 'unknown' — we do not assume "no requirement" from silence.
//
// Declaration convention (EligibilityDeclaration.type === 'license'):
//   value is the plain name of a license the user holds, e.g. "Registered Nurse".
//   One declaration row per license.
import type { EligibilityDeclaration, EvidenceItem } from '@prisma/client';
import type { GateListing, GateEvalResult } from '../index';

const LICENSE_REQUIREMENT_PATTERNS = [
  /licen[cs]e required:\s*([^.\n]+)/i,
  /requires? an? (?:active |current |valid )*([a-z][a-z\s]*?) licen[cs]e/i,
  /must (?:hold|have) an? (?:active |current |valid )*([a-z][a-z\s]*?) licen[cs]e/i,
];

function detectRequiredLicense(descriptionText: string | null): string | null {
  const text = descriptionText ?? '';
  for (const pattern of LICENSE_REQUIREMENT_PATTERNS) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return null;
}

export function evaluateLicense(
  listing: GateListing,
  declarations: EligibilityDeclaration[],
  _evidence: EvidenceItem[]
): GateEvalResult {
  const required = detectRequiredLicense(listing.descriptionText);

  if (!required) {
    return {
      result: 'unknown',
      reason:
        'This listing does not mention any license requirement, so we cannot confirm whether one applies. Missing from the listing.',
      evidenceRefs: [],
    };
  }

  const declaredLicenses = declarations.filter((d) => d.type === 'license');

  if (declaredLicenses.length === 0) {
    return {
      result: 'unknown',
      reason: `This listing requires a ${required} license, and you have not declared holding any professional license. Missing from your profile.`,
      evidenceRefs: [],
    };
  }

  const match = declaredLicenses.find(
    (d) => d.value.trim().toLowerCase() === required.toLowerCase()
  );

  if (match) {
    return {
      result: 'pass',
      reason: `This listing requires a ${required} license, and you declared holding it.`,
      evidenceRefs: [match.id],
    };
  }

  return {
    result: 'fail',
    reason: `This listing requires a ${required} license, and your declared licenses (${declaredLicenses.map((d) => d.value).join(', ')}) do not include it.`,
    evidenceRefs: declaredLicenses.map((d) => d.id),
  };
}
