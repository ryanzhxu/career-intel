import { describe, it, expect } from 'vitest';
import { evaluateLicense } from '../evaluators/license';
import type { GateListing } from '../index';
import type { EligibilityDeclaration } from '@prisma/client';

function makeListing(overrides: Partial<GateListing> = {}): GateListing {
  return {
    id: 'listing-1',
    dedupeKey: 'dedupe-1',
    canonicalSourceId: 'source-1',
    title: 'Registered Nurse',
    companyName: 'City Hospital',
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
    type: 'license',
    value: 'Registered Nurse',
    evidenceItemId: null,
    declaredAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('license gate', () => {
  it('listing silent on license requirement -> unknown, gap is in the listing', () => {
    const listing = makeListing({ descriptionText: 'Join our care team.' });

    const outcome = evaluateLicense(listing, [], []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('listing');
  });

  it('listing requires a license, user declared it -> pass', () => {
    const listing = makeListing({ descriptionText: 'Requires an active Registered Nurse license.' });
    const declarations = [makeDeclaration({ value: 'Registered Nurse' })];

    const outcome = evaluateLicense(listing, declarations, []);

    expect(outcome.result).toBe('pass');
  });

  it('listing requires a license, user declared a different one -> fail', () => {
    const listing = makeListing({ descriptionText: 'Requires an active Registered Nurse license.' });
    const declarations = [makeDeclaration({ value: 'Physical Therapist' })];

    const outcome = evaluateLicense(listing, declarations, []);

    expect(outcome.result).toBe('fail');
  });

  it('listing requires a license, user has no license declarations -> unknown, gap is in the profile', () => {
    const listing = makeListing({ descriptionText: 'Requires an active Registered Nurse license.' });

    const outcome = evaluateLicense(listing, [], []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('profile');
  });
});
