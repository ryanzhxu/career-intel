// Dimension: evidence_strength
//
// value is 0-100 and is meaningful ONLY within this dimension.
//
// Counts CONFIRMED EvidenceItem rows (verifiedByUser === true) and how many
// of them appear relevant to this listing's text (keyword match — a
// heuristic, not a real relevance judgment). No confirmed evidence at all is
// 'absent', never a zero value with ordinary confidence: a user with zero
// evidence and a user whose evidence just doesn't happen to match this
// listing are different situations, and only the first is 'absent'.
import type { DimensionInput, DimensionResult } from './types';
import { clamp, containsPhrase } from './types';

export function scoreEvidenceStrength(input: DimensionInput): DimensionResult {
  const confirmed = input.evidence.filter((e) => e.verifiedByUser);

  if (confirmed.length === 0) {
    const reason =
      input.evidence.length === 0
        ? 'You have no evidence items in your profile.'
        : `You have ${input.evidence.length} evidence item(s), but none are confirmed (verifiedByUser). Unconfirmed evidence is not counted.`;
    return {
      dimension: 'evidence_strength',
      value: 0,
      confidence: 'low',
      basis: 'absent',
      explanation: `${reason} Missing from your profile.`,
    };
  }

  const listingText = `${input.listing.title} ${input.listing.descriptionText ?? ''}`;
  const relevant = confirmed.filter((e) => containsPhrase(listingText, e.text));

  const countScore = clamp(confirmed.length * 15, 0, 60);
  const relevanceScore = (relevant.length / confirmed.length) * 40;
  const value = clamp(Math.round(countScore + relevanceScore), 0, 100);

  return {
    dimension: 'evidence_strength',
    value,
    confidence: relevant.length > 0 ? 'medium' : 'low',
    basis: 'inferred',
    explanation: `${confirmed.length} confirmed evidence item(s) in your profile, ${relevant.length} of which appear relevant to this listing by keyword match (a heuristic, not a verified relevance judgment).`,
  };
}
