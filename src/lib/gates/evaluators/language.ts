// Gate: language
//
// Matches a required spoken/written language (parsed from descriptionText —
// JobListing has no structured language field) against the user's declared
// languages. If the listing never mentions a language requirement, the
// result is 'unknown' — we do not assume "no requirement" from silence.
//
// Declaration convention (EligibilityDeclaration.type === 'language'):
//   value is the plain name of a language the user speaks, e.g. "German".
//   One declaration row per language.
import type { EligibilityDeclaration, EvidenceItem } from '@prisma/client';
import type { GateListing, GateEvalResult } from '../index';

const LANGUAGE_REQUIREMENT_PATTERNS = [
  /fluency in ([a-z]+) (?:is )?required/i,
  /must speak ([a-z]+)/i,
  /proficiency in ([a-z]+) (?:is )?(?:required|needed)/i,
  /([a-z]+) language (?:is )?required/i,
  /requires? (?:fluent |native )?([a-z]+) speakers?/i,
];

function detectRequiredLanguage(descriptionText: string | null): string | null {
  const text = descriptionText ?? '';
  for (const pattern of LANGUAGE_REQUIREMENT_PATTERNS) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return null;
}

export function evaluateLanguage(
  listing: GateListing,
  declarations: EligibilityDeclaration[],
  _evidence: EvidenceItem[]
): GateEvalResult {
  const required = detectRequiredLanguage(listing.descriptionText);

  if (!required) {
    return {
      result: 'unknown',
      reason:
        'This listing does not mention any language requirement, so we cannot confirm whether one applies. Missing from the listing.',
      evidenceRefs: [],
    };
  }

  const declaredLanguages = declarations.filter((d) => d.type === 'language');

  if (declaredLanguages.length === 0) {
    return {
      result: 'unknown',
      reason: `This listing requires ${required}, and you have not declared any languages you speak. Missing from your profile.`,
      evidenceRefs: [],
    };
  }

  const match = declaredLanguages.find(
    (d) => d.value.trim().toLowerCase() === required.toLowerCase()
  );

  if (match) {
    return {
      result: 'pass',
      reason: `This listing requires ${required}, and you declared speaking it.`,
      evidenceRefs: [match.id],
    };
  }

  return {
    result: 'fail',
    reason: `This listing requires ${required}, and your declared languages (${declaredLanguages.map((d) => d.value).join(', ')}) do not include it.`,
    evidenceRefs: declaredLanguages.map((d) => d.id),
  };
}
