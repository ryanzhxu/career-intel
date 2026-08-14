import { describe, it, expect } from 'vitest';
import { evaluateLocation } from '../evaluators/location';
import type { GateListing } from '../index';
import type { EligibilityDeclaration } from '@prisma/client';

function makeListing(overrides: Partial<GateListing> = {}): GateListing {
  return {
    id: 'listing-1',
    dedupeKey: 'dedupe-1',
    canonicalSourceId: 'source-1',
    title: 'Backend Engineer',
    companyName: 'Initech',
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
    ...overrides,
  };
}

function makeDeclaration(overrides: Partial<EligibilityDeclaration> = {}): EligibilityDeclaration {
  return {
    id: 'decl-1',
    tenantId: 'tenant-1',
    userId: 'user-1',
    type: 'locationLimit',
    value: JSON.stringify({ allowedArrangements: ['remote', 'hybrid'], allowedCountries: ['US'] }),
    evidenceItemId: null,
    declaredAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('location gate', () => {
  it('remote/hybrid/onsite ambiguity -> unknown, NOT pass, gap is in the listing', () => {
    const listing = makeListing({ locationText: 'Austin, TX' }); // no arrangement keyword
    const declarations = [makeDeclaration()];

    const outcome = evaluateLocation(listing, declarations, []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.result).not.toBe('pass');
    expect(outcome.reason.toLowerCase()).toContain('listing');
  });

  it('remote listing within declared allowed arrangements and country -> pass', () => {
    const listing = makeListing({ locationText: 'Remote (US)', countryCode: 'US' });
    const declarations = [makeDeclaration()];

    const outcome = evaluateLocation(listing, declarations, []);

    expect(outcome.result).toBe('pass');
  });

  it('onsite listing outside declared allowed arrangements -> fail', () => {
    const listing = makeListing({ locationText: 'Onsite in Austin, TX', countryCode: 'US' });
    const declarations = [makeDeclaration({ value: JSON.stringify({ allowedArrangements: ['remote'], allowedCountries: [] }) })];

    const outcome = evaluateLocation(listing, declarations, []);

    expect(outcome.result).toBe('fail');
  });

  it('remote listing in a country outside declared allowed countries -> fail', () => {
    const listing = makeListing({ locationText: 'Remote', countryCode: 'DE' });
    const declarations = [makeDeclaration({ value: JSON.stringify({ allowedArrangements: ['remote'], allowedCountries: ['US'] }) })];

    const outcome = evaluateLocation(listing, declarations, []);

    expect(outcome.result).toBe('fail');
  });

  it('zero declarations -> unknown, gap is in the profile', () => {
    const listing = makeListing({ locationText: 'Remote', countryCode: 'US' });

    const outcome = evaluateLocation(listing, [], []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('profile');
  });
});
