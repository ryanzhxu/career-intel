// Seam test: scoring must decode real encoder output from
// src/lib/declarations.ts, never a hand-rolled format of its own.
//
// Why this test exists: DECISIONS.md records that T-08 (writer) and T-14
// (reader) independently invented two different encodings for
// EligibilityDeclaration.value, and every one of their own unit tests still
// passed because each side was internally consistent — the mismatch was
// only visible by feeding one side's real output into the other side's real
// reader. This file does exactly that for the scoring dimensions that read
// declarations: feed them values produced by declarations.ts's own
// encoders, not a value this test file made up by hand.
import { describe, it, expect } from 'vitest';
import { encodeSalaryFloor, encodeLocationLimit, encodeList } from '@/lib/declarations';
import { scoreAll } from '../index';
import type { DimensionInput } from '../dimensions/types';
import type { EligibilityDeclaration } from '@prisma/client';

type ScoringListing = DimensionInput['listing'];

function makeDeclaration(overrides: Partial<EligibilityDeclaration>): EligibilityDeclaration {
  return {
    id: 'decl-1',
    tenantId: 'tenant-1',
    userId: 'user-1',
    type: 'seniority',
    value: '',
    evidenceItemId: null,
    declaredAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeListing(overrides: Partial<ScoringListing> = {}): ScoringListing {
  return {
    id: 'listing-1',
    dedupeKey: 'dedupe-1',
    canonicalSourceId: 'source-1',
    title: 'Senior Engineer',
    companyName: 'Acme Corp',
    locationText: 'Remote',
    countryCode: 'US',
    employmentType: 'permanent',
    seniority: 'senior',
    descriptionText: 'Fully remote role.',
    postedAt: new Date(),
    lastSeenAt: new Date(),
    closedAt: null,
    applyUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    compensationRecords: [
      {
        id: 'comp-1',
        jobListingId: 'listing-1',
        minAmount: 130000,
        maxAmount: 130000,
        currency: 'USD',
        period: 'year',
        basis: 'posted',
        grossOrNet: null,
        includesBonus: false,
        observedAt: new Date(),
        sourceUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    ...overrides,
  };
}

describe('declarations seam — scoring reads real encoded values, not a hand-rolled format', () => {
  it('a real encodeSalaryFloor() value round-trips through compensation_fit', () => {
    const encoded = encodeSalaryFloor({ amount: 100000, currency: 'USD', period: 'year' });
    const declarations = [makeDeclaration({ type: 'salaryFloor', value: encoded })];

    const results = scoreAll({ listing: makeListing(), declarations, evidence: [] });
    const comp = results.find((r) => r.dimension === 'compensation_fit')!;

    // If the encoding disagreed, this would silently fall back to
    // 'absent: you have not declared a floor' even though the user did —
    // exactly the T-08/T-14 failure mode.
    expect(comp.explanation).not.toMatch(/have not declared/i);
    expect(comp.basis).not.toBe('absent');
    expect(comp.basis).toBe('declared');
  });

  it('a real encodeLocationLimit() value round-trips through location_fit', () => {
    const encoded = encodeLocationLimit({ allowedArrangements: ['remote'], allowedCountries: ['US'] });
    const declarations = [makeDeclaration({ type: 'locationLimit', value: encoded })];

    const results = scoreAll({ listing: makeListing(), declarations, evidence: [] });
    const loc = results.find((r) => r.dimension === 'location_fit')!;

    expect(loc.explanation).not.toMatch(/have not declared/i);
    expect(loc.basis).not.toBe('absent');
  });

  it('a real encodeList() value round-trips through seniority_fit', () => {
    const encoded = encodeList(['mid', 'senior']);
    const declarations = [makeDeclaration({ type: 'seniority', value: encoded })];

    const results = scoreAll({ listing: makeListing({ seniority: 'senior' }), declarations, evidence: [] });
    const sen = results.find((r) => r.dimension === 'seniority_fit')!;

    expect(sen.basis).not.toBe('absent');
    expect(sen.value).toBe(100);
  });

  it('an encoded value for a country the user did NOT declare does not silently pass as a match', () => {
    const encoded = encodeLocationLimit({ allowedArrangements: ['onsite'], allowedCountries: ['DE'] });
    const declarations = [makeDeclaration({ type: 'locationLimit', value: encoded })];

    const results = scoreAll({ listing: makeListing(), declarations, evidence: [] }); // listing is remote/US
    const loc = results.find((r) => r.dimension === 'location_fit')!;

    expect(loc.basis).not.toBe('absent'); // data was readable...
    expect(loc.value).toBeLessThan(50); // ...but correctly scores as a poor fit, not a guessed pass.
  });
});
