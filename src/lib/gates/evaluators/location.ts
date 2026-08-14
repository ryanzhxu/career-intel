// Gate: location
//
// Matches the listing's work arrangement (remote / hybrid / onsite) and
// country against the user's declared location limits. JobListing has no
// structured "arrangement" field, so it is inferred from locationText (with
// descriptionText as a fallback). When the arrangement can't be determined,
// the result is 'unknown' — remote/hybrid/onsite ambiguity is never
// defaulted to 'pass'.
//
// Declaration convention (EligibilityDeclaration.type === 'locationLimit'):
//   value is a JSON string:
//   { "allowedArrangements": ["remote","hybrid","onsite"], "allowedCountries": ["US","CA"] }
//   allowedCountries: [] means "any country is fine" (e.g. a fully remote-only
//   declarant with no country restriction).
import type { EligibilityDeclaration, EvidenceItem } from '@prisma/client';
import type { GateListing, GateEvalResult } from '../index';

type Arrangement = 'remote' | 'hybrid' | 'onsite';

function detectArrangement(listing: GateListing): Arrangement | null {
  const text = `${listing.locationText ?? ''} ${listing.descriptionText ?? ''}`.toLowerCase();
  if (/\bhybrid\b/.test(text)) return 'hybrid';
  if (/\bremote\b/.test(text)) return 'remote';
  if (/\bon-?site\b|\bin[- ]office\b/.test(text)) return 'onsite';
  return null;
}

interface LocationLimitValue {
  allowedArrangements: Arrangement[];
  allowedCountries: string[];
}

function parseLocationLimitValue(raw: string): LocationLimitValue | null {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.allowedArrangements) && Array.isArray(parsed?.allowedCountries)) {
      return parsed as LocationLimitValue;
    }
    return null;
  } catch {
    return null;
  }
}

export function evaluateLocation(
  listing: GateListing,
  declarations: EligibilityDeclaration[],
  _evidence: EvidenceItem[]
): GateEvalResult {
  const declaration = declarations.find((d) => d.type === 'locationLimit');
  const parsed = declaration ? parseLocationLimitValue(declaration.value) : null;

  if (!declaration || !parsed) {
    return {
      result: 'unknown',
      reason: 'You have not declared any location limits (allowed work arrangements or countries). Missing from your profile.',
      evidenceRefs: [],
    };
  }

  const arrangement = detectArrangement(listing);

  if (!arrangement) {
    return {
      result: 'unknown',
      reason:
        'This listing does not specify whether the role is remote, hybrid, or onsite, so we cannot confirm it fits your declared location limits. Missing from the listing.',
      evidenceRefs: [declaration.id],
    };
  }

  if (!parsed.allowedArrangements.includes(arrangement)) {
    return {
      result: 'fail',
      reason: `This listing is ${arrangement}, which is outside your declared allowed work arrangements (${parsed.allowedArrangements.join(', ') || 'none'}).`,
      evidenceRefs: [declaration.id],
    };
  }

  // A remote role is generally not tied to a single office location, so a
  // country restriction only applies when the listing actually states one.
  if (arrangement !== 'remote' && !listing.countryCode) {
    return {
      result: 'unknown',
      reason: `This listing is ${arrangement} but does not specify a country, so we cannot confirm it fits your declared allowed countries. Missing from the listing.`,
      evidenceRefs: [declaration.id],
    };
  }

  if (
    listing.countryCode &&
    parsed.allowedCountries.length > 0 &&
    !parsed.allowedCountries.includes(listing.countryCode)
  ) {
    return {
      result: 'fail',
      reason: `This listing is in ${listing.countryCode}, which is outside your declared allowed countries (${parsed.allowedCountries.join(', ')}).`,
      evidenceRefs: [declaration.id],
    };
  }

  return {
    result: 'pass',
    reason: `This listing is ${arrangement}${listing.countryCode ? ` in ${listing.countryCode}` : ''}, matching your declared location limits.`,
    evidenceRefs: [declaration.id],
  };
}
