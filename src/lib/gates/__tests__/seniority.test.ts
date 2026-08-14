import { describe, it, expect } from 'vitest';
import { evaluateSeniority } from '../evaluators/seniority';
import type { GateListing } from '../index';
import type { EligibilityDeclaration } from '@prisma/client';

function makeListing(overrides: Partial<GateListing> = {}): GateListing {
  return {
    id: 'listing-1',
    dedupeKey: 'dedupe-1',
    canonicalSourceId: 'source-1',
    title: 'Senior Engineer',
    companyName: 'Wayne Enterprises',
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
    type: 'seniority',
    value: 'mid,senior',
    evidenceItemId: null,
    declaredAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('seniority gate', () => {
  it('listing silent on seniority -> unknown, gap is in the listing', () => {
    const listing = makeListing({ seniority: null });

    const outcome = evaluateSeniority(listing, [makeDeclaration()], []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('listing');
  });

  it('listing seniority value is unparseable -> unknown, gap is in the listing', () => {
    const listing = makeListing({ seniority: 'ninja rockstar' });

    const outcome = evaluateSeniority(listing, [makeDeclaration()], []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('listing');
  });

  it('user has not declared a preference -> unknown, gap is in the profile', () => {
    const listing = makeListing({ seniority: 'senior' });

    const outcome = evaluateSeniority(listing, [], []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('profile');
  });

  it('listing seniority matches declared preference -> pass', () => {
    const listing = makeListing({ seniority: 'senior' });

    const outcome = evaluateSeniority(listing, [makeDeclaration({ value: 'mid,senior' })], []);

    expect(outcome.result).toBe('pass');
  });

  it('listing seniority does not match declared preference -> fail', () => {
    const listing = makeListing({ seniority: 'intern' });

    const outcome = evaluateSeniority(listing, [makeDeclaration({ value: 'mid,senior' })], []);

    expect(outcome.result).toBe('fail');
  });
});
