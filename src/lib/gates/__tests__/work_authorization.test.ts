import { describe, it, expect } from 'vitest';
import { evaluateWorkAuthorization } from '../evaluators/work_authorization';
import type { GateListing } from '../index';
import type { EligibilityDeclaration } from '@prisma/client';

function makeListing(overrides: Partial<GateListing> = {}): GateListing {
  return {
    id: 'listing-1',
    dedupeKey: 'dedupe-1',
    canonicalSourceId: 'source-1',
    title: 'Software Engineer',
    companyName: 'Acme Corp',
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
    type: 'workAuth',
    value: JSON.stringify({ countryCode: 'US', status: 'needs-sponsorship' }),
    evidenceItemId: null,
    declaredAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('work_authorization gate', () => {
  // THE CRITICAL TEST: a listing silent on sponsorship + a user who needs
  // sponsorship must be 'unknown' — never 'pass', never 'fail'. If anyone
  // later adds a default (`?? 'pass'`, `|| 'fail'`, etc.) this must fail loudly.
  it('listing silent on sponsorship + user needs sponsorship -> unknown (NOT pass, NOT fail)', () => {
    const listing = makeListing({ countryCode: 'US', descriptionText: 'We build great software. Join our team!' });
    const declarations = [makeDeclaration({ value: JSON.stringify({ countryCode: 'US', status: 'needs-sponsorship' }) })];

    const outcome = evaluateWorkAuthorization(listing, declarations, []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.result).not.toBe('pass');
    expect(outcome.result).not.toBe('fail');
    expect(outcome.reason).toMatch(/sponsorship/i);
    expect(outcome.reason.toLowerCase()).toContain('listing');
  });

  it('listing explicitly states "no visa sponsorship" + user needs sponsorship -> fail with a readable reason', () => {
    const listing = makeListing({
      countryCode: 'US',
      descriptionText: 'This role offers no visa sponsorship at this time.',
    });
    const declarations = [makeDeclaration({ value: JSON.stringify({ countryCode: 'US', status: 'needs-sponsorship' }) })];

    const outcome = evaluateWorkAuthorization(listing, declarations, []);

    expect(outcome.result).toBe('fail');
    expect(outcome.reason).toContain('no visa sponsorship');
    expect(outcome.reason).toContain('US');
    expect(outcome.reason.length).toBeGreaterThan(10);
  });

  it('listing states sponsorship is available + user needs sponsorship -> pass', () => {
    const listing = makeListing({
      countryCode: 'US',
      descriptionText: 'Visa sponsorship is available for the right candidate.',
    });
    const declarations = [makeDeclaration({ value: JSON.stringify({ countryCode: 'US', status: 'needs-sponsorship' }) })];

    const outcome = evaluateWorkAuthorization(listing, declarations, []);

    expect(outcome.result).toBe('pass');
  });

  it('user is authorized (citizen/PR) -> pass regardless of listing sponsorship silence', () => {
    const listing = makeListing({ countryCode: 'US', descriptionText: null });
    const declarations = [makeDeclaration({ value: JSON.stringify({ countryCode: 'US', status: 'authorized' }) })];

    const outcome = evaluateWorkAuthorization(listing, declarations, []);

    expect(outcome.result).toBe('pass');
  });

  it('zero declarations -> unknown, gap is in the profile', () => {
    const listing = makeListing({ countryCode: 'US', descriptionText: 'No visa sponsorship available.' });

    const outcome = evaluateWorkAuthorization(listing, [], []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('profile');
  });

  it('listing has no countryCode -> unknown, gap is in the listing', () => {
    const listing = makeListing({ countryCode: null, descriptionText: 'No visa sponsorship available.' });
    const declarations = [makeDeclaration({ value: JSON.stringify({ countryCode: 'US', status: 'needs-sponsorship' }) })];

    const outcome = evaluateWorkAuthorization(listing, declarations, []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('listing');
  });

  it('user declared authorization for a different country -> unknown, gap is in the profile', () => {
    const listing = makeListing({ countryCode: 'DE', descriptionText: 'No visa sponsorship available.' });
    const declarations = [makeDeclaration({ value: JSON.stringify({ countryCode: 'US', status: 'needs-sponsorship' }) })];

    const outcome = evaluateWorkAuthorization(listing, declarations, []);

    expect(outcome.result).toBe('unknown');
    expect(outcome.reason.toLowerCase()).toContain('profile');
  });
});
