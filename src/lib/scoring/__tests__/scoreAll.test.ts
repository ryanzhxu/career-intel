import { describe, it, expect } from 'vitest';
import { scoreAll } from '../index';
import { DIMENSION_NAMES } from '../dimensions/types';
import type { DimensionInput } from '../dimensions/types';
import type { EligibilityDeclaration, EvidenceItem } from '@prisma/client';

type ScoringListing = DimensionInput['listing'];

function makeListing(overrides: Partial<ScoringListing> = {}): ScoringListing {
  return {
    id: 'listing-1',
    dedupeKey: 'dedupe-1',
    canonicalSourceId: 'source-1',
    title: 'Software Engineer',
    companyName: 'Acme Corp',
    locationText: 'Remote (US)',
    countryCode: 'US',
    employmentType: 'permanent',
    seniority: 'senior',
    descriptionText: 'We build great software. Fully remote. Requires Python and React.',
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
        minAmount: 150000,
        maxAmount: 180000,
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

function makeDeclaration(overrides: Partial<EligibilityDeclaration> = {}): EligibilityDeclaration {
  return {
    id: 'decl-1',
    tenantId: 'tenant-1',
    userId: 'user-1',
    type: 'seniority',
    value: 'senior',
    evidenceItemId: null,
    declaredAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeEvidence(overrides: Partial<EvidenceItem> = {}): EvidenceItem {
  return {
    id: 'ev-1',
    tenantId: 'tenant-1',
    userId: 'user-1',
    kind: 'skill',
    text: 'Python',
    startDate: null,
    endDate: null,
    verifiedByUser: true,
    sourceNote: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

// Keys the product must never produce anywhere in scoring output — a single
// blended/combined number defeats the entire point of factor rows.
const BANNED_KEYS = ['total', 'overall', 'blended', 'combined', 'matchScore', 'overallScore', 'score', 'match'];

describe('scoreAll', () => {
  it('always returns exactly 8 rows, one per dimension, for a fully-populated input', () => {
    const listing = makeListing();
    const declarations = [
      makeDeclaration({ id: 'd-sen', type: 'seniority', value: 'senior' }),
      makeDeclaration({
        id: 'd-sal',
        type: 'salaryFloor',
        value: JSON.stringify({ amount: 120000, currency: 'USD', period: 'year' }),
      }),
      makeDeclaration({
        id: 'd-loc',
        type: 'locationLimit',
        value: JSON.stringify({ allowedArrangements: ['remote'], allowedCountries: ['US'] }),
      }),
    ];
    const evidence = [makeEvidence()];

    const results = scoreAll({ listing, declarations, evidence });

    expect(results).toHaveLength(8);
    expect(new Set(results.map((r) => r.dimension))).toEqual(new Set(DIMENSION_NAMES));
  });

  it('always returns exactly 8 rows for a near-empty listing with no declarations and no evidence', () => {
    const listing = makeListing({
      locationText: null,
      countryCode: null,
      employmentType: null,
      seniority: null,
      descriptionText: null,
      postedAt: null,
      compensationRecords: [],
    });

    const results = scoreAll({ listing, declarations: [], evidence: [] });

    expect(results).toHaveLength(8);
    expect(new Set(results.map((r) => r.dimension))).toEqual(new Set(DIMENSION_NAMES));

    // With nothing declared and nothing parseable, every dimension should
    // honestly report absent rather than guess a number.
    for (const r of results) {
      expect(r.basis).toBe('absent');
      expect(r.confidence).toBe('low');
    }
  });

  it('THE CRITICAL TEST: scoreAll returns only 8 dimension rows, and no row carries a total/overall/blended/combined/match(Score) key', () => {
    const listing = makeListing();
    const results = scoreAll({ listing, declarations: [], evidence: [] });

    expect(Array.isArray(results)).toBe(true);
    expect(results).toHaveLength(8);

    for (const row of results) {
      const keys = Object.keys(row).sort();
      expect(keys).toEqual(['basis', 'confidence', 'dimension', 'explanation', 'value']);
      for (const banned of BANNED_KEYS) {
        expect(keys).not.toContain(banned);
      }
    }
  });

  it('compensation_fit: no compensation on the listing -> absent, low confidence, and no numeric estimate in the explanation', () => {
    const listing = makeListing({ compensationRecords: [] });
    const declarations = [
      makeDeclaration({
        id: 'd-sal',
        type: 'salaryFloor',
        value: JSON.stringify({ amount: 120000, currency: 'USD', period: 'year' }),
      }),
    ];

    const results = scoreAll({ listing, declarations, evidence: [] });
    const comp = results.find((r) => r.dimension === 'compensation_fit')!;

    expect(comp.basis).toBe('absent');
    expect(comp.confidence).toBe('low');
    expect(comp.value).toBe(0);
    // The "no compensation" branch returns before ever looking at the
    // user's declared floor, so no figure of any kind — real or guessed —
    // appears in the explanation.
    expect(comp.explanation).not.toMatch(/\d/);
    expect(comp.explanation.toLowerCase()).toMatch(/does not disclose/);
    expect(comp.explanation.toLowerCase()).toMatch(/missing from the listing/);
  });

  it('recency: null postedAt -> absent, not a high recency value', () => {
    const listing = makeListing({ postedAt: null });
    const results = scoreAll({ listing, declarations: [], evidence: [] });
    const recency = results.find((r) => r.dimension === 'recency')!;

    expect(recency.basis).toBe('absent');
    expect(recency.confidence).toBe('low');
    expect(recency.value).toBe(0);
  });

  it('evidence_strength: user with no evidence -> absent', () => {
    const listing = makeListing();
    const results = scoreAll({ listing, declarations: [], evidence: [] });
    const evidenceStrength = results.find((r) => r.dimension === 'evidence_strength')!;

    expect(evidenceStrength.basis).toBe('absent');
    expect(evidenceStrength.confidence).toBe('low');
  });

  it('evidence_strength: unconfirmed evidence (verifiedByUser: false) does not count -> absent, and says so', () => {
    const listing = makeListing();
    const evidence = [makeEvidence({ verifiedByUser: false })];
    const results = scoreAll({ listing, declarations: [], evidence });
    const evidenceStrength = results.find((r) => r.dimension === 'evidence_strength')!;

    expect(evidenceStrength.basis).toBe('absent');
    expect(evidenceStrength.explanation.toLowerCase()).toMatch(/not confirmed|none are confirmed/);
  });

  it('industry_fit and company_stage_fit are always absent — no data source exists for either', () => {
    const listing = makeListing();
    const results = scoreAll({ listing, declarations: [], evidence: [] });
    const industry = results.find((r) => r.dimension === 'industry_fit')!;
    const stage = results.find((r) => r.dimension === 'company_stage_fit')!;

    expect(industry.basis).toBe('absent');
    expect(stage.basis).toBe('absent');
  });
});
