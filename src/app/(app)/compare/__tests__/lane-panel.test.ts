/**
 * Tests formatMedianCompensationText (lane-panel.tsx) fed with REAL output
 * from computeCompensationStats() (src/lib/search/dual-lane.ts) — not a
 * hand-written stand-in for that function's shape. This is the same real
 * function T-39's own tests exercise.
 */
import { describe, it, expect } from 'vitest';
import { computeCompensationStats } from '@/lib/search/dual-lane';
import { formatMedianCompensationText } from '../lane-panel';

describe('formatMedianCompensationText', () => {
  it('says "insufficient data" (never a fabricated number) when fewer than 2 disclosed records exist', () => {
    const stats = computeCompensationStats([{ basis: 'posted', minAmount: 100000, maxAmount: 120000, currency: 'USD' }]);
    expect(stats.medianAmount).toBeNull();
    expect(formatMedianCompensationText(stats)).toMatch(/insufficient data/i);
  });

  it('never includes not-disclosed or market-estimate records in the rendered median', () => {
    const stats = computeCompensationStats([
      { basis: 'posted', minAmount: 100000, maxAmount: 100000, currency: 'USD' },
      { basis: 'posted', minAmount: 120000, maxAmount: 120000, currency: 'USD' },
      { basis: 'not-disclosed', minAmount: null, maxAmount: null, currency: null },
      { basis: 'market-estimate', minAmount: 500000, maxAmount: 500000, currency: 'USD' },
    ]);
    expect(stats.medianAmount).toBe(110000);
    const text = formatMedianCompensationText(stats);
    expect(text).toContain('110,000 USD');
    expect(text).toContain('posted figures only');
  });

  it('labels a mixed-basis median as "posted/recruiter figures", not a single basis', () => {
    const stats = computeCompensationStats([
      { basis: 'posted', minAmount: 80000, maxAmount: 80000, currency: 'USD' },
      { basis: 'recruiter', minAmount: 100000, maxAmount: 100000, currency: 'USD' },
    ]);
    expect(stats.medianBasis).toBe('mixed');
    expect(formatMedianCompensationText(stats)).toContain('posted/recruiter figures only');
  });
});
