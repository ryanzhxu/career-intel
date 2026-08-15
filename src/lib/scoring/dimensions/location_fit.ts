// Dimension: location_fit
//
// value is 0-100 and is meaningful ONLY within this dimension.
//
// JobListing has no structured work-arrangement field, so remote/hybrid/
// onsite is derived from locationText/descriptionText via keyword matching
// — the same limitation src/lib/gates/evaluators/location.ts documents.
// That makes this dimension 'inferred' whenever both sides have data
// (nothing here is read out of a genuine structured field), and 'absent'
// when either side is missing.
//
// Declaration convention (EligibilityDeclaration.type === 'locationLimit')
// is decoded exclusively via decodeLocationLimit from src/lib/declarations.ts
// — never hand-rolled here.
import { decodeLocationLimit } from '@/lib/declarations';
import type { DimensionInput, DimensionResult } from './types';
import { clamp } from './types';

type Arrangement = 'remote' | 'hybrid' | 'onsite';

function detectArrangement(listing: DimensionInput['listing']): Arrangement | null {
  const text = `${listing.locationText ?? ''} ${listing.descriptionText ?? ''}`.toLowerCase();
  if (/\bhybrid\b/.test(text)) return 'hybrid';
  if (/\bremote\b/.test(text)) return 'remote';
  if (/\bon-?site\b|\bin[- ]office\b/.test(text)) return 'onsite';
  return null;
}

function absent(explanation: string): DimensionResult {
  return { dimension: 'location_fit', value: 0, confidence: 'low', basis: 'absent', explanation };
}

export function scoreLocationFit(input: DimensionInput): DimensionResult {
  const declaration = input.declarations.find((d) => d.type === 'locationLimit');
  const parsed = declaration ? decodeLocationLimit(declaration.value) : null;

  if (!parsed) {
    return absent(
      'You have not declared any location limits (allowed work arrangements or countries). Missing from your profile.'
    );
  }

  const arrangement = detectArrangement(input.listing);

  if (!arrangement) {
    return absent(
      'This listing does not specify whether the role is remote, hybrid, or onsite. Missing from the listing.'
    );
  }

  let value = parsed.allowedArrangements.includes(arrangement) ? 60 : 10;
  let confidence: 'high' | 'medium' = 'medium';

  if (!input.listing.countryCode) {
    // Arrangement-only signal; the country component can't be evaluated
    // because the listing doesn't state one.
  } else if (
    parsed.allowedCountries.length === 0 ||
    parsed.allowedCountries.includes(input.listing.countryCode)
  ) {
    value += 40;
    confidence = 'high';
  } else {
    value += 5;
    confidence = 'high';
  }

  value = clamp(value, 0, 100);

  return {
    dimension: 'location_fit',
    value,
    confidence,
    basis: 'inferred',
    explanation: `This listing appears to be ${arrangement}${input.listing.countryCode ? ` in ${input.listing.countryCode}` : ' (country not specified)'}, compared against your declared allowed arrangements (${parsed.allowedArrangements.join(', ') || 'none'}) and countries (${parsed.allowedCountries.join(', ') || 'any'}).`,
  };
}
