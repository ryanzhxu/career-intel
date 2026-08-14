/**
 * Compensation normalizer tests
 *
 * CRITICAL: These tests enforce the hard rule that NEVER allows inventing
 * a compensation figure. When a source states no pay, the result must be
 * "Not disclosed" with NO numeric value anywhere.
 */

import { describe, it, expect } from 'vitest';
import {
  parseCompensation,
  formatForDisplay,
  toComparable,
  HOURS_PER_YEAR,
  DAYS_PER_YEAR,
  MONTHS_PER_YEAR,
  type CompensationRecord,
} from '@/lib/normalize/compensation';

// ============================================================
// PARSE COMPENSATION
// ============================================================

describe('parseCompensation', () => {
  describe('standard US salary range', () => {
    it('parses "$120,000 - $150,000 per year"', () => {
      const result = parseCompensation('$120,000 - $150,000 per year');

      expect(result.minAmount).toBe(120000);
      expect(result.maxAmount).toBe(150000);
      expect(result.currency).toBeNull(); // "$" is ambiguous
      expect(result.period).toBe('year');
      expect(result.basis).toBe('posted');
      expect(result.includesBonus).toBe(false);
    });

    it('parses range with dashes (–)', () => {
      const result = parseCompensation('$150k–$200k per year');

      expect(result.minAmount).toBe(150000);
      expect(result.maxAmount).toBe(200000);
      expect(result.period).toBe('year');
      expect(result.basis).toBe('posted');
    });

    it('parses range with "to"', () => {
      const result = parseCompensation('$80,000 to $100,000 annually');

      expect(result.minAmount).toBe(80000);
      expect(result.maxAmount).toBe(100000);
      expect(result.period).toBe('year');
      expect(result.basis).toBe('posted');
    });
  });

  describe('currency detection', () => {
    it('detects ambiguous "$" and leaves currency null (not USD)', () => {
      const result = parseCompensation('$75,000 per year');

      // This is the critical requirement: "$" is ambiguous (USD, HKD, SGD, CAD, AUD)
      // So we return null, not "USD"
      expect(result.currency).toBeNull();
      expect(result.minAmount).toBe(75000);
      expect(result.maxAmount).toBe(75000);
      expect(result.basis).toBe('posted');
    });

    it('detects unambiguous currencies', () => {
      const gbp = parseCompensation('£45,000 per annum');
      expect(gbp.currency).toBe('GBP');
      expect(gbp.minAmount).toBe(45000);
      expect(gbp.basis).toBe('posted');
    });

    it('detects EUR symbol', () => {
      const eur = parseCompensation('€60,000 pro Jahr');
      expect(eur.currency).toBe('EUR');
      expect(eur.minAmount).toBe(60000);
      expect(eur.basis).toBe('posted');
    });

    it('detects ISO 4217 codes', () => {
      const sgd = parseCompensation('SGD 8,000 monthly');
      expect(sgd.currency).toBe('SGD');
      expect(sgd.minAmount).toBe(8000);
      expect(sgd.period).toBe('month');
      expect(sgd.basis).toBe('posted');
    });

    it('detects HKD currency code', () => {
      const hkd = parseCompensation('HK$45,000/month');
      expect(hkd.currency).toBeNull(); // Because "$" is still present
      expect(hkd.minAmount).toBe(45000);
      expect(hkd.period).toBe('month');
      expect(hkd.basis).toBe('posted');
    });
  });

  describe('period detection', () => {
    it('detects "per year" period', () => {
      const result = parseCompensation('$100,000 per year');
      expect(result.period).toBe('year');
    });

    it('detects "pa" abbreviation (per annum)', () => {
      const result = parseCompensation('€50,000 pa');
      expect(result.period).toBe('year');
    });

    it('detects "annually"', () => {
      const result = parseCompensation('$120,000 annually');
      expect(result.period).toBe('year');
    });

    it('detects "per month" period', () => {
      const result = parseCompensation('$5,000 per month');
      expect(result.period).toBe('month');
      expect(result.minAmount).toBe(5000);
    });

    it('detects "monthly"', () => {
      const result = parseCompensation('$4,500 monthly');
      expect(result.period).toBe('month');
    });

    it('detects "per day" period', () => {
      const result = parseCompensation('$300 per day');
      expect(result.period).toBe('day');
      expect(result.minAmount).toBe(300);
    });

    it('detects "per hour" period', () => {
      const result = parseCompensation('$55/hour');
      expect(result.period).toBe('hour');
      expect(result.minAmount).toBe(55);
    });

    it('detects "hourly"', () => {
      const result = parseCompensation('$45 hourly');
      expect(result.period).toBe('hour');
    });

    it('leaves period null when amount is present but no period stated', () => {
      const result = parseCompensation('$100,000');
      expect(result.minAmount).toBe(100000);
      expect(result.period).toBeNull(); // No period stated
      expect(result.basis).toBe('posted'); // But we still found an amount
    });
  });

  describe('amount formats', () => {
    it('parses "k" suffix (thousands)', () => {
      const result = parseCompensation('120k per year');
      expect(result.minAmount).toBe(120000);
    });

    it('parses "K" suffix uppercase', () => {
      const result = parseCompensation('$150K annually');
      expect(result.minAmount).toBe(150000);
    });

    it('parses decimal amounts with k', () => {
      const result = parseCompensation('$120.5k per year');
      expect(result.minAmount).toBe(120500);
    });

    it('parses numbers with commas', () => {
      const result = parseCompensation('$1,500,000 per year');
      expect(result.minAmount).toBe(1500000);
    });

    it('handles single amount as min and max', () => {
      const result = parseCompensation('$100,000 per year');
      expect(result.minAmount).toBe(100000);
      expect(result.maxAmount).toBe(100000);
    });
  });

  describe('bonus and gross/net detection', () => {
    it('detects bonus in text', () => {
      const result = parseCompensation('$120,000 per year plus bonus');
      expect(result.includesBonus).toBe(true);
      expect(result.minAmount).toBe(120000);
      expect(result.basis).toBe('posted');
    });

    it('detects commission', () => {
      const result = parseCompensation('$50,000 base + commission');
      expect(result.includesBonus).toBe(true);
    });

    it('detects gross indicator', () => {
      const result = parseCompensation('€60,000 gross per year');
      expect(result.grossOrNet).toBe('gross');
    });

    it('detects net indicator', () => {
      const result = parseCompensation('£50,000 net per year');
      expect(result.grossOrNet).toBe('net');
    });
  });

  // ============================================================
  // CRITICAL TEST: No-Pay-Stated Input
  // ============================================================

  describe('THE CRITICAL TEST: no pay information provided', () => {
    it('returns basis "not-disclosed" with ALL amounts null when text is empty', () => {
      const result = parseCompensation('');

      expect(result.basis).toBe('not-disclosed');
      expect(result.minAmount).toBeNull();
      expect(result.maxAmount).toBeNull();
      expect(result.currency).toBeNull();
      expect(result.period).toBeNull();
    });

    it('returns basis "not-disclosed" with ALL amounts null when text contains no compensation data', () => {
      const result = parseCompensation(
        'We are looking for a talented software engineer to join our team. ' +
          'You will work on exciting projects with a great team.'
      );

      expect(result.basis).toBe('not-disclosed');
      expect(result.minAmount).toBeNull();
      expect(result.maxAmount).toBeNull();
      expect(result.currency).toBeNull();
      expect(result.period).toBeNull();

      // FAIL LOUDLY if any numeric value appears in result
      const resultStr = JSON.stringify(result);
      const hasNumericValue = /\d+/.test(resultStr);
      expect(
        hasNumericValue,
        'CRITICAL FAILURE: numeric amount found in no-pay-stated result'
      ).toBe(false);
    });

    it('CRITICAL: assert that formatForDisplay("Not disclosed") returns exactly "Not disclosed" for no-pay record', () => {
      const noPay: CompensationRecord = {
        minAmount: null,
        maxAmount: null,
        currency: null,
        period: null,
        basis: 'not-disclosed',
        grossOrNet: null,
        includesBonus: false,
      };

      const display = formatForDisplay(noPay);

      // Must be EXACTLY "Not disclosed"
      expect(display).toBe('Not disclosed');
      // Verify it's not a number or estimate
      expect(display).not.toMatch(/\d/);
      expect(display).not.toContain('estimate');
    });

    it('CRITICAL: no numeric value anywhere in parsed result for "Salary: Competitive"', () => {
      const result = parseCompensation('Salary: Competitive');

      expect(result.basis).toBe('not-disclosed');
      expect(result.minAmount).toBeNull();
      expect(result.maxAmount).toBeNull();

      const resultStr = JSON.stringify(result);
      const hasNumericValue = /\d+/.test(resultStr);
      expect(
        hasNumericValue,
        'CRITICAL: numeric amount found when text says "Competitive"'
      ).toBe(false);
    });

    it('CRITICAL: no numeric value for "Apply to learn more about compensation"', () => {
      const result = parseCompensation('Apply to learn more about compensation');

      expect(result.basis).toBe('not-disclosed');
      expect(result.minAmount).toBeNull();
      expect(result.maxAmount).toBeNull();

      const resultStr = JSON.stringify(result);
      expect(resultStr).not.toMatch(/\d+/);
    });
  });

  // ============================================================
  // FORMAT FOR DISPLAY
  // ============================================================

  describe('formatForDisplay', () => {
    it('returns exactly "Not disclosed" for not-disclosed basis', () => {
      const record: CompensationRecord = {
        minAmount: null,
        maxAmount: null,
        currency: null,
        period: null,
        basis: 'not-disclosed',
        grossOrNet: null,
        includesBonus: false,
      };

      const display = formatForDisplay(record);
      expect(display).toBe('Not disclosed');
    });

    it('formats posted salary with currency and period', () => {
      const record: CompensationRecord = {
        minAmount: 120000,
        maxAmount: 150000,
        currency: 'USD',
        period: 'year',
        basis: 'posted',
        grossOrNet: null,
        includesBonus: false,
      };

      const display = formatForDisplay(record);
      expect(display).toContain('USD');
      expect(display).toContain('120,000');
      expect(display).toContain('150,000');
      expect(display).toContain('year');
      expect(display).not.toContain('(posted)'); // posted doesn't need label
    });

    it('includes basis label for recruiter estimates', () => {
      const record: CompensationRecord = {
        minAmount: 80000,
        maxAmount: 100000,
        currency: 'GBP',
        period: 'year',
        basis: 'recruiter',
        grossOrNet: null,
        includesBonus: false,
      };

      const display = formatForDisplay(record);
      expect(display).toContain('recruiter');
      expect(display).toContain('GBP');
    });

    it('includes basis label for market estimates', () => {
      const record: CompensationRecord = {
        minAmount: 75000,
        maxAmount: 95000,
        currency: 'EUR',
        period: 'year',
        basis: 'market-estimate',
        grossOrNet: null,
        includesBonus: false,
      };

      const display = formatForDisplay(record);
      expect(display).toContain('market-estimate');
    });

    it('formats hourly rate', () => {
      const record: CompensationRecord = {
        minAmount: 45,
        maxAmount: 55,
        currency: 'USD',
        period: 'hour',
        basis: 'posted',
        grossOrNet: null,
        includesBonus: false,
      };

      const display = formatForDisplay(record);
      expect(display).toContain('45');
      expect(display).toContain('55');
      expect(display).toContain('hour');
    });

    it('handles records with no amounts', () => {
      const record: CompensationRecord = {
        minAmount: null,
        maxAmount: null,
        currency: 'USD',
        period: 'year',
        basis: 'posted',
        grossOrNet: null,
        includesBonus: false,
      };

      const display = formatForDisplay(record);
      expect(display).toContain('Posted');
      expect(display).toContain('Not available');
    });
  });

  // ============================================================
  // CONVERSION (toComparable)
  // ============================================================

  describe('toComparable', () => {
    it('ALWAYS returns isEstimate true, even for same period', () => {
      const record: CompensationRecord = {
        minAmount: 120000,
        maxAmount: 140000,
        currency: 'USD',
        period: 'year',
        basis: 'posted',
        grossOrNet: null,
        includesBonus: false,
      };

      const result = toComparable(record, 'year');

      // CRITICAL: isEstimate is ALWAYS true, even when no conversion needed
      expect(result.isEstimate).toBe(true);
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.warnings.some(w => w.includes('estimate'))).toBe(true);
    });

    it('returns value null for not-disclosed record', () => {
      const record: CompensationRecord = {
        minAmount: null,
        maxAmount: null,
        currency: null,
        period: null,
        basis: 'not-disclosed',
        grossOrNet: null,
        includesBonus: false,
      };

      const result = toComparable(record, 'year');

      expect(result.value).toBeNull();
      expect(result.isEstimate).toBe(true);
      expect(result.basis).toBe('not-disclosed');
      expect(result.warnings[0]).toContain('not-disclosed');
    });

    it('returns value null when record has no amounts', () => {
      const record: CompensationRecord = {
        minAmount: null,
        maxAmount: null,
        currency: 'USD',
        period: 'year',
        basis: 'posted',
        grossOrNet: null,
        includesBonus: false,
      };

      const result = toComparable(record, 'year');

      expect(result.value).toBeNull();
      expect(result.warnings).toContain('No amount available in source record');
    });

    it('converts hourly to annual using explicit assumptions', () => {
      const record: CompensationRecord = {
        minAmount: 50,
        maxAmount: 60,
        currency: 'USD',
        period: 'hour',
        basis: 'posted',
        grossOrNet: null,
        includesBonus: false,
      };

      const result = toComparable(record, 'year');

      expect(result.value).toBe((55 * HOURS_PER_YEAR)); // average of 50-60
      expect(result.isEstimate).toBe(true);
      expect(result.warnings.some(w => w.includes('hourly') && w.includes(String(HOURS_PER_YEAR)))).toBe(true);
    });

    it('converts annual to monthly', () => {
      const record: CompensationRecord = {
        minAmount: 120000,
        maxAmount: 120000,
        currency: 'EUR',
        period: 'year',
        basis: 'posted',
        grossOrNet: null,
        includesBonus: false,
      };

      const result = toComparable(record, 'month');

      expect(result.value).toBe(120000 / MONTHS_PER_YEAR);
      expect(result.isEstimate).toBe(true);
      expect(result.warnings.some(w => w.includes('monthly'))).toBe(true);
    });

    it('converts daily to annual', () => {
      const record: CompensationRecord = {
        minAmount: 300,
        maxAmount: 350,
        currency: 'GBP',
        period: 'day',
        basis: 'posted',
        grossOrNet: null,
        includesBonus: false,
      };

      const result = toComparable(record, 'year');

      expect(result.value).toBe((325 * DAYS_PER_YEAR)); // average of 300-350
      expect(result.isEstimate).toBe(true);
      expect(result.warnings.some(w => w.includes('daily') && w.includes(String(DAYS_PER_YEAR)))).toBe(true);
    });

    it('includes FX rate in result when provided', () => {
      const record: CompensationRecord = {
        minAmount: 100000,
        maxAmount: 120000,
        currency: 'EUR',
        period: 'year',
        basis: 'posted',
        grossOrNet: null,
        includesBonus: false,
      };

      const fxData = { rate: 1.1, date: '2026-08-13' };
      const result = toComparable(record, 'year', 'USD', fxData);

      expect(result.fxRate).toBe(1.1);
      expect(result.fxDate).toBe('2026-08-13');
      expect(result.value).toBe((110000 * 1.1)); // average * FX rate
    });
  });

  // ============================================================
  // REAL GREENHOUSE FIXTURE DATA
  // ============================================================

  describe('real Greenhouse fixture data', () => {
    it('parses Account Executive Sydney listing (no compensation mentioned)', () => {
      // From greenhouse.json fixture, Account Executive, Public Sector job
      // The content is: "<div>Account Executive job description</div>"
      // No compensation mentioned

      const result = parseCompensation('<div>Account Executive job description</div>');

      expect(result.basis).toBe('not-disclosed');
      expect(result.minAmount).toBeNull();
      expect(result.maxAmount).toBeNull();
    });

    it('CRITICAL: formatForDisplay for Greenhouse no-pay listing returns exactly "Not disclosed"', () => {
      const noPay: CompensationRecord = {
        minAmount: null,
        maxAmount: null,
        currency: null,
        period: null,
        basis: 'not-disclosed',
        grossOrNet: null,
        includesBonus: false,
      };

      const display = formatForDisplay(noPay);

      // This assertion must pass for every listing that states no pay
      expect(display).toBe('Not disclosed');
    });
  });

  // ============================================================
  // EDGE CASES AND PROTECTION
  // ============================================================

  describe('edge cases and protection against inference', () => {
    it('does not infer pay from job title', () => {
      const result = parseCompensation(
        'Senior Software Engineer at Google'
      );

      // NO inference from title or company
      expect(result.basis).toBe('not-disclosed');
      expect(result.minAmount).toBeNull();
      expect(result.maxAmount).toBeNull();
    });

    it('does not infer pay from location', () => {
      const result = parseCompensation(
        'Software Engineer in San Francisco, California'
      );

      // NO inference from location
      expect(result.basis).toBe('not-disclosed');
      expect(result.minAmount).toBeNull();
      expect(result.maxAmount).toBeNull();
    });

    it('does not infer pay from seniority level', () => {
      const result = parseCompensation(
        'Senior Manager with 10+ years experience'
      );

      // NO inference from seniority
      expect(result.basis).toBe('not-disclosed');
      expect(result.minAmount).toBeNull();
      expect(result.maxAmount).toBeNull();
    });

    it('does not assume annual period when only amount is stated', () => {
      const result = parseCompensation('Salary: $100,000');

      expect(result.minAmount).toBe(100000);
      expect(result.period).toBeNull(); // Do NOT assume "year"
      expect(result.basis).toBe('posted'); // But we found an amount
    });

    it('does not assume USD for ambiguous $', () => {
      const result = parseCompensation('Salary range: $50,000 – $70,000');

      expect(result.currency).toBeNull(); // Not "USD"
      expect(result.minAmount).toBe(50000);
      expect(result.maxAmount).toBe(70000);
    });
  });
});
