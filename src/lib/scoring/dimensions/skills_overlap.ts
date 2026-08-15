// Dimension: skills_overlap
//
// value is 0-100 and is meaningful ONLY within this dimension — never
// compare it to another dimension's value.
//
// JobListing has no structured "skills" field, so this compares the user's
// confirmed skill evidence (EvidenceItem, kind === 'skill') against the
// listing's free text (title + descriptionText) with a plain substring
// match. That is a heuristic over free text, not an extraction of a real
// field, so basis is 'inferred' whenever both sides have data — used
// sparingly, and said explicitly in the explanation below, per the rule
// that inferred bases must say so.
import type { DimensionInput, DimensionResult } from './types';
import { clamp, containsPhrase } from './types';

export function scoreSkillsOverlap(input: DimensionInput): DimensionResult {
  const skills = input.evidence.filter((e) => e.kind === 'skill');

  if (skills.length === 0) {
    return {
      dimension: 'skills_overlap',
      value: 0,
      confidence: 'low',
      basis: 'absent',
      explanation:
        'No skills evidence (EvidenceItem kind "skill") in your profile. Missing from your profile.',
    };
  }

  const listingText = `${input.listing.title} ${input.listing.descriptionText ?? ''}`.trim();

  if (!listingText) {
    return {
      dimension: 'skills_overlap',
      value: 0,
      confidence: 'low',
      basis: 'absent',
      explanation:
        'This listing has no title or description text to compare your skills against. Missing from the listing.',
    };
  }

  const matched = skills.filter((s) => containsPhrase(listingText, s.text));
  const value = clamp(Math.round((matched.length / skills.length) * 100), 0, 100);

  return {
    dimension: 'skills_overlap',
    value,
    // Only a partial description means the keyword match had less text to
    // work with, so the signal is weaker.
    confidence: input.listing.descriptionText ? 'medium' : 'low',
    basis: 'inferred',
    explanation: `${matched.length} of ${skills.length} of your declared skills were found by keyword match (not a structured skills field) in this listing's title/description. This is an inferred signal, not a confirmed match.`,
  };
}
