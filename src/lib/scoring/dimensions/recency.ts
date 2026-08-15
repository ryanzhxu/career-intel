// Dimension: recency
//
// value is 0-100 and is meaningful ONLY within this dimension.
//
// Derived only from JobListing.postedAt. If postedAt is null we do not
// assume the listing is recent — basis is 'absent', never a high value.
import type { DimensionInput, DimensionResult } from './types';
import { clamp } from './types';

// Linear decay window: a listing posted "now" scores 100, one posted this
// many days ago or longer scores 0. An explicit, documented constant, not a
// hidden assumption.
const DECAY_WINDOW_DAYS = 90;

export function scoreRecency(input: DimensionInput): DimensionResult {
  if (!input.listing.postedAt) {
    return {
      dimension: 'recency',
      value: 0,
      confidence: 'low',
      basis: 'absent',
      explanation: 'This listing has no postedAt date. Missing from the listing — we do not assume it is recent.',
    };
  }

  const daysSincePosted = Math.max(
    0,
    (Date.now() - input.listing.postedAt.getTime()) / (1000 * 60 * 60 * 24)
  );
  const value = clamp(Math.round(100 - (daysSincePosted / DECAY_WINDOW_DAYS) * 100), 0, 100);

  return {
    dimension: 'recency',
    value,
    confidence: 'high',
    basis: 'parsed',
    explanation: `This listing was posted ${Math.round(daysSincePosted)} day(s) ago (postedAt: ${input.listing.postedAt.toISOString()}).`,
  };
}
