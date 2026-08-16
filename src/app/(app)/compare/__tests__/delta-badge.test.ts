/**
 * Tests the REAL exported pure functions from delta-badge.tsx directly.
 * Nothing here hand-simulates the component's expected output — each
 * assertion calls the actual formatter and checks its actual return value.
 */
import { describe, it, expect } from 'vitest';
import {
  directionOf,
  formatListingsDelta,
  formatEligibleRateDelta,
  formatCompensationDelta,
  describeCompensationIncomparability,
} from '../delta-badge';

describe('directionOf', () => {
  it('positive for > 0, negative for < 0, neutral for 0', () => {
    expect(directionOf(5)).toBe('positive');
    expect(directionOf(-5)).toBe('negative');
    expect(directionOf(0)).toBe('neutral');
  });
});

describe('formatListingsDelta', () => {
  it('renders a signed count with a text label for a positive delta', () => {
    expect(formatListingsDelta(12)).toBe('+12 listings in relocation lane vs local');
  });

  it('renders a signed count with a text label for a negative delta', () => {
    expect(formatListingsDelta(-3)).toBe('-3 listings in relocation lane vs local');
  });

  it('uses singular "listing" for +/-1', () => {
    expect(formatListingsDelta(1)).toBe('+1 listing in relocation lane vs local');
    expect(formatListingsDelta(-1)).toBe('-1 listing in relocation lane vs local');
  });

  it('says "no difference" in text for zero, never a bare 0', () => {
    expect(formatListingsDelta(0)).toBe('No difference in listings count between lanes');
  });
});

describe('formatEligibleRateDelta', () => {
  it('converts a fraction to whole percentage points with a text label', () => {
    expect(formatEligibleRateDelta(0.12)).toBe('+12 percentage points eligible in relocation lane vs local');
    expect(formatEligibleRateDelta(-0.05)).toBe('-5 percentage points eligible in relocation lane vs local');
  });

  it('says "no difference" for zero', () => {
    expect(formatEligibleRateDelta(0)).toBe('No difference in eligible rate between lanes');
  });
});

describe('formatCompensationDelta', () => {
  it('renders signed amount, currency, and basis in the label', () => {
    expect(formatCompensationDelta(15000, 'USD', 'posted')).toBe(
      '+15,000 USD median compensation (posted figures) in relocation lane vs local'
    );
    expect(formatCompensationDelta(-2500, 'SGD', 'mixed')).toBe(
      '-2,500 SGD median compensation (mixed posted/recruiter figures) in relocation lane vs local'
    );
  });
});

describe('describeCompensationIncomparability', () => {
  it('explains insufficient data when either side has no median', () => {
    const text = describeCompensationIncomparability(
      { medianAmount: null, currency: null },
      { medianAmount: 90000, currency: 'USD' }
    );
    expect(text).toMatch(/not enough disclosed compensation data/i);
  });

  it('explains a currency mismatch when both sides have medians in different currencies', () => {
    const text = describeCompensationIncomparability(
      { medianAmount: 80000, currency: 'USD' },
      { medianAmount: 90000, currency: 'SGD' }
    );
    expect(text).toContain('USD');
    expect(text).toContain('SGD');
    expect(text).toMatch(/not directly comparable/i);
  });
});
