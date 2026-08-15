// Dimension: seniority_fit
//
// value is 0-100 and is meaningful ONLY within this dimension.
//
// Declaration convention (EligibilityDeclaration.type === 'seniority'):
// value is a comma-separated list of acceptable levels — the same
// convention src/lib/gates/evaluators/seniority.ts reads. declarations.ts
// does not export a dedicated encode/decodeSeniority pair, but it does
// export decodeList as the shared codec for exactly this "simple
// list-valued declaration" shape, and documents language/employmentType as
// examples — seniority follows the identical shape, so decodeList is the
// correct decoder here per the "decode through declarations.ts, never
// hand-roll a format" rule.
import { decodeList } from '@/lib/declarations';
import type { DimensionInput, DimensionResult } from './types';
import { clamp } from './types';

// Same recognized vocabulary as the seniority gate. A level outside this
// set is treated as unparseable, not guessed at.
const LEVEL_ORDER = [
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

function normalize(v: string): string {
  return v.trim().toLowerCase();
}

function absent(explanation: string): DimensionResult {
  return { dimension: 'seniority_fit', value: 0, confidence: 'low', basis: 'absent', explanation };
}

export function scoreSeniorityFit(input: DimensionInput): DimensionResult {
  const declaration = input.declarations.find((d) => d.type === 'seniority');

  if (!declaration) {
    return absent('You have not declared an acceptable seniority level. Missing from your profile.');
  }

  const accepted = decodeList(declaration.value).map(normalize).filter(Boolean);

  if (accepted.length === 0) {
    return absent(
      'Your declared seniority preference could not be read as any level. Missing from your profile.'
    );
  }

  if (!input.listing.seniority) {
    return absent('This listing does not specify a seniority level. Missing from the listing.');
  }

  const listingLevel = normalize(input.listing.seniority);

  if (accepted.includes(listingLevel)) {
    return {
      dimension: 'seniority_fit',
      value: 100,
      confidence: 'high',
      basis: 'declared',
      explanation: `This listing's seniority (${input.listing.seniority}) is exactly one you declared accepting (${accepted.join(', ')}).`,
    };
  }

  const listingIdx = LEVEL_ORDER.indexOf(listingLevel);
  if (listingIdx === -1) {
    return absent(
      `This listing's seniority value ("${input.listing.seniority}") is not a recognized level, so it cannot be compared to your declared preference. Missing from the listing.`
    );
  }

  const distances = accepted
    .map((level) => LEVEL_ORDER.indexOf(level))
    .filter((idx) => idx !== -1)
    .map((idx) => Math.abs(idx - listingIdx));

  if (distances.length === 0) {
    return absent(
      'Your declared seniority preference could not be read as any recognized level. Missing from your profile.'
    );
  }

  const minDistance = Math.min(...distances);
  const value = clamp(100 - minDistance * 25, 0, 100);

  return {
    dimension: 'seniority_fit',
    value,
    confidence: 'medium',
    basis: 'declared',
    explanation: `This listing's seniority (${input.listing.seniority}) is ${minDistance} level(s) away from your declared acceptable levels (${accepted.join(', ')}).`,
  };
}
