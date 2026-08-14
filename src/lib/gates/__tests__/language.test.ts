import { describe, it, expect } from 'vitest';
import { evaluateLanguage } from '../evaluators/language';
import type { GateListing } from '../index';
import type { EligibilityDeclaration } from '@prisma/client';

function makeListing(overrides: Partial<GateListing> = {}): GateListing {
  return {
    id: 'listing-1',
    dedupeKey: 'dedupe-1',
    canonicalSourceId: 'source-1',
    title: 'Support Engineer',
    companyName: 'Globex',
    locationText: null,
    countryCode: 'DE',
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
    type: 'language',
    value: 'German',
    evidenceItemId: null,
    declaredAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('language gate', () => {
  it('listing silent on language requirement -> unknown, gap is in the listing', () => {
    const listing = makeListing({ descriptionText: 'Great team, great product.' });

    const outcome = evaluateLanguage(listing, [], []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('listing');
  });

  it('listing requires a language, user declared it -> pass', () => {
    const listing = makeListing({ descriptionText: 'Fluency in German is required.' });
    const declarations = [makeDeclaration({ value: 'German' })];

    const outcome = evaluateLanguage(listing, declarations, []);

    expect(outcome.result).toBe('pass');
  });

  it('listing requires a language, user declared a different one -> fail', () => {
    const listing = makeListing({ descriptionText: 'Fluency in German is required.' });
    const declarations = [makeDeclaration({ value: 'French' })];

    const outcome = evaluateLanguage(listing, declarations, []);

    expect(outcome.result).toBe('fail');
  });

  it('listing requires a language, user has no language declarations -> unknown, gap is in the profile', () => {
    const listing = makeListing({ descriptionText: 'Fluency in German is required.' });

    const outcome = evaluateLanguage(listing, [], []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('profile');
  });
});
