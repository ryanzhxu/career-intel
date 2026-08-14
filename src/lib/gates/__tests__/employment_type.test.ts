import { describe, it, expect } from 'vitest';
import { evaluateEmploymentType } from '../evaluators/employment_type';
import type { GateListing } from '../index';
import type { EligibilityDeclaration } from '@prisma/client';

function makeListing(overrides: Partial<GateListing> = {}): GateListing {
  return {
    id: 'listing-1',
    dedupeKey: 'dedupe-1',
    canonicalSourceId: 'source-1',
    title: 'Product Manager',
    companyName: 'Soylent Co',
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
    type: 'employmentType',
    value: 'permanent',
    evidenceItemId: null,
    declaredAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('employment_type gate', () => {
  it('listing silent on employment type -> unknown, gap is in the listing', () => {
    const listing = makeListing({ employmentType: null });

    const outcome = evaluateEmploymentType(listing, [makeDeclaration()], []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('listing');
  });

  it('user has not declared a preference -> unknown, gap is in the profile', () => {
    const listing = makeListing({ employmentType: 'permanent' });

    const outcome = evaluateEmploymentType(listing, [], []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('profile');
  });

  it('listing employment type matches declared preference -> pass', () => {
    const listing = makeListing({ employmentType: 'permanent' });

    const outcome = evaluateEmploymentType(listing, [makeDeclaration({ value: 'permanent,contract' })], []);

    expect(outcome.result).toBe('pass');
  });

  it('listing employment type does not match declared preference -> fail', () => {
    const listing = makeListing({ employmentType: 'contract' });

    const outcome = evaluateEmploymentType(listing, [makeDeclaration({ value: 'permanent' })], []);

    expect(outcome.result).toBe('fail');
  });
});
