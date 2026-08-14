import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import { evaluateAll, persistEvaluations, type GateListing } from '../index';
import { seedGateRules } from '../../../../prisma/seed-gate-rules';
import type { EligibilityDeclaration } from '@prisma/client';

function makeListing(overrides: Partial<GateListing> = {}): GateListing {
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
    descriptionText: 'Visa sponsorship is available. Fluency in English is required.',
    postedAt: null,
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
    type: 'workAuth',
    value: JSON.stringify({ countryCode: 'US', status: 'needs-sponsorship' }),
    evidenceItemId: null,
    declaredAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

const ALL_MATCHING_DECLARATIONS: EligibilityDeclaration[] = [
  makeDeclaration({ id: 'd-workauth', type: 'workAuth', value: JSON.stringify({ countryCode: 'US', status: 'needs-sponsorship' }) }),
  makeDeclaration({ id: 'd-language', type: 'language', value: 'English' }),
  makeDeclaration({ id: 'd-location', type: 'locationLimit', value: JSON.stringify({ allowedArrangements: ['remote'], allowedCountries: ['US'] }) }),
  makeDeclaration({ id: 'd-salary', type: 'salaryFloor', value: JSON.stringify({ amount: 120000, currency: 'USD', period: 'year' }) }),
  makeDeclaration({ id: 'd-employment', type: 'employmentType', value: 'permanent' }),
  makeDeclaration({ id: 'd-seniority', type: 'seniority', value: 'senior' }),
  // no 'license' declaration — the fixture listing never mentions a license
  // requirement, so the license gate is silent -> unknown regardless.
];

describe('evaluateAll — overallGateStatus precedence', () => {
  it('all seven gates passing -> eligible', () => {
    // license gate has no requirement text in the fixture listing, so it is
    // 'unknown' by design (silent listing). Swap in a listing with no license
    // language and confirm all seven can pass simultaneously by using a
    // listing whose license gate is naturally not triggered — the license
    // evaluator treats "no requirement mentioned" as unknown, so to get a
    // true all-pass we assert on the six gates that CAN be forced to pass
    // plus a license-silent listing being excluded is not possible: instead
    // we verify eligible by using a listing where every evaluator has enough
    // information to reach 'pass', including a license requirement that is met.
    const listing = makeListing({
      descriptionText:
        'Visa sponsorship is available. Fluency in English is required. Requires an active Registered Nurse license.',
    });
    const declarations = [
      ...ALL_MATCHING_DECLARATIONS,
      makeDeclaration({ id: 'd-license', type: 'license', value: 'Registered Nurse' }),
    ];

    const { evaluations, overallGateStatus } = evaluateAll(listing, declarations, []);

    expect(evaluations).toHaveLength(7);
    for (const evaluation of evaluations) {
      expect(evaluation.result).toBe('pass');
    }
    expect(overallGateStatus).toBe('eligible');
  });

  it('one fail + several unknowns -> blocked (fail wins)', () => {
    const listing = makeListing({
      descriptionText: 'No visa sponsorship available.', // triggers work_authorization fail
      employmentType: null, // triggers unknown
      seniority: null, // triggers unknown
    });
    const declarations = [
      makeDeclaration({ id: 'd-workauth', type: 'workAuth', value: JSON.stringify({ countryCode: 'US', status: 'needs-sponsorship' }) }),
    ];

    const { evaluations, overallGateStatus } = evaluateAll(listing, declarations, []);

    const results = evaluations.map((e) => e.result);
    expect(results).toContain('fail');
    expect(results).toContain('unknown');
    expect(overallGateStatus).toBe('blocked');
  });

  it('zero declarations -> all gates unknown -> needs-review', () => {
    const listing = makeListing();

    const { evaluations, overallGateStatus } = evaluateAll(listing, [], []);

    for (const evaluation of evaluations) {
      expect(evaluation.result).toBe('unknown');
    }
    expect(overallGateStatus).toBe('needs-review');
  });
});

describe('persistEvaluations', () => {
  let tenantId: string;
  let userId: string;
  let jobListingId: string;
  let searchRunId: string;
  let assessmentId: string;

  beforeEach(async () => {
    await seedGateRules(db);

    const tenant = await db.tenant.create({ data: { name: 'Test Tenant' } });
    tenantId = tenant.id;

    const user = await db.user.create({
      data: { tenantId, email: `user-${crypto.randomUUID()}@example.com` },
    });
    userId = user.id;

    const source = await db.source.create({
      data: { key: `source-${crypto.randomUUID()}`, displayName: 'Test Source', authBasis: 'public-api' },
    });

    const jobListing = await db.jobListing.create({
      data: {
        dedupeKey: `dedupe-${crypto.randomUUID()}`,
        canonicalSourceId: source.id,
        title: 'Software Engineer',
        companyName: 'Acme Corp',
        lastSeenAt: new Date(),
      },
    });
    jobListingId = jobListing.id;

    const savedSearch = await db.savedSearch.create({
      data: {
        tenantId,
        userId,
        name: 'Test Search',
        mode: 'local',
        criteria: {},
        refreshCadence: 'weekly',
      },
    });

    const searchRun = await db.searchRun.create({
      data: {
        tenantId,
        savedSearchId: savedSearch.id,
        startedAt: new Date(),
        status: 'completed',
      },
    });
    searchRunId = searchRun.id;

    const assessment = await db.opportunityAssessment.create({
      data: {
        tenantId,
        userId,
        jobListingId,
        searchRunId,
        overallGateStatus: 'needs-review',
      },
    });
    assessmentId = assessment.id;
  });

  it('writes one GateEvaluation row per evaluation, matching the computed results', async () => {
    const listing = makeListing({ id: jobListingId });
    const { evaluations } = evaluateAll(listing, [], []);

    const rows = await persistEvaluations(db, assessmentId, evaluations);

    expect(rows).toHaveLength(7);

    const stored = await db.gateEvaluation.findMany({ where: { assessmentId } });
    expect(stored).toHaveLength(7);
    for (const row of stored) {
      expect(row.result).toBe('unknown'); // zero declarations passed in above
      expect(typeof row.reason).toBe('string');
    }
  });
});
