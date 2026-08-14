import { describe, it, expect } from 'vitest';
import { evaluateSalaryFloor } from '../evaluators/salary_floor';
import type { GateListing } from '../index';
import type { EligibilityDeclaration, CompensationRecord } from '@prisma/client';

function makeListing(overrides: Partial<GateListing> = {}): GateListing {
  return {
    id: 'listing-1',
    dedupeKey: 'dedupe-1',
    canonicalSourceId: 'source-1',
    title: 'Data Analyst',
    companyName: 'Umbrella Inc',
    locationText: null,
    countryCode: 'US',
    employmentType: null,
    seniority: null,
    descriptionText: null,
    postedAt: null,
    lastSeenAt: new Date(),
    closedAt: null,
    applyUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    compensationRecords: [],
    ...overrides,
  };
}

function makeCompensationRecord(overrides: Partial<CompensationRecord> = {}): CompensationRecord {
  return {
    id: 'comp-1',
    jobListingId: 'listing-1',
    minAmount: null,
    maxAmount: null,
    currency: null,
    period: null,
    basis: 'not-disclosed',
    grossOrNet: null,
    includesBonus: false,
    observedAt: new Date(),
    sourceUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeDeclaration(overrides: Partial<EligibilityDeclaration> = {}): EligibilityDeclaration {
  return {
    id: 'decl-1',
    tenantId: 'tenant-1',
    userId: 'user-1',
    type: 'salaryFloor',
    value: JSON.stringify({ amount: 120000, currency: 'USD', period: 'year' }),
    evidenceItemId: null,
    declaredAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('salary_floor gate', () => {
  // Compensation not disclosed + a declared salary floor must be 'unknown' —
  // never 'fail', never 'pass' — and the reason must never contain an
  // estimated figure.
  it('compensation not disclosed + declared floor -> unknown (NOT fail, NOT pass), no estimated figure anywhere', () => {
    const listing = makeListing({
      compensationRecords: [makeCompensationRecord({ basis: 'not-disclosed', minAmount: null, maxAmount: null })],
    });
    const declarations = [makeDeclaration()];

    const outcome = evaluateSalaryFloor(listing, declarations, []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.result).not.toBe('fail');
    expect(outcome.result).not.toBe('pass');
    expect(outcome.reason.toLowerCase()).toContain('listing');
    // No number resembling an estimated dollar figure should appear in the reason.
    expect(outcome.reason).not.toMatch(/\d/);
  });

  it('listing has no compensation records at all + declared floor -> unknown, gap is in the listing', () => {
    const listing = makeListing({ compensationRecords: [] });
    const declarations = [makeDeclaration()];

    const outcome = evaluateSalaryFloor(listing, declarations, []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('listing');
  });

  it('disclosed compensation meets declared floor -> pass', () => {
    const listing = makeListing({
      compensationRecords: [
        makeCompensationRecord({ basis: 'posted', minAmount: 130000, maxAmount: 150000, currency: 'USD', period: 'year' }),
      ],
    });
    const declarations = [makeDeclaration({ value: JSON.stringify({ amount: 120000, currency: 'USD', period: 'year' }) })];

    const outcome = evaluateSalaryFloor(listing, declarations, []);

    expect(outcome.result).toBe('pass');
  });

  it('disclosed compensation is below declared floor -> fail', () => {
    const listing = makeListing({
      compensationRecords: [
        makeCompensationRecord({ basis: 'posted', minAmount: 80000, maxAmount: 90000, currency: 'USD', period: 'year' }),
      ],
    });
    const declarations = [makeDeclaration({ value: JSON.stringify({ amount: 120000, currency: 'USD', period: 'year' }) })];

    const outcome = evaluateSalaryFloor(listing, declarations, []);

    expect(outcome.result).toBe('fail');
  });

  it('zero declarations -> unknown, gap is in the profile', () => {
    const listing = makeListing({
      compensationRecords: [
        makeCompensationRecord({ basis: 'posted', minAmount: 130000, currency: 'USD', period: 'year' }),
      ],
    });

    const outcome = evaluateSalaryFloor(listing, [], []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('profile');
  });
});
