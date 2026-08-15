// This test file gets its own isolated SQLite database (see
// vitest.globalSetup.ts / vitest.setup.ts) — no seed data, so every fixture
// row used below is created here.
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import { scoreAll, persistScores } from '../index';
import type { DimensionInput } from '../dimensions/types';

describe('persistScores', () => {
  let tenantId: string;
  let userId: string;
  let jobListingId: string;
  let assessmentId: string;

  beforeEach(async () => {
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

    const assessment = await db.opportunityAssessment.create({
      data: {
        tenantId,
        userId,
        jobListingId,
        searchRunId: searchRun.id,
        overallGateStatus: 'needs-review',
      },
    });
    assessmentId = assessment.id;
  });

  it('writes exactly 8 FactorScore rows, matching the computed values', async () => {
    const jobListing = await db.jobListing.findUniqueOrThrow({ where: { id: jobListingId } });

    const input: DimensionInput = {
      listing: { ...jobListing, compensationRecords: [] },
      declarations: [],
      evidence: [],
    };

    const scores = scoreAll(input);
    expect(scores).toHaveLength(8);

    const rows = await persistScores(db, assessmentId, scores);
    expect(rows).toHaveLength(8);

    const stored = await db.factorScore.findMany({ where: { assessmentId } });
    expect(stored).toHaveLength(8);

    const storedByDimension = new Map(stored.map((r) => [r.dimension, r]));
    for (const score of scores) {
      const row = storedByDimension.get(score.dimension);
      expect(row).toBeDefined();
      expect(row!.value).toBe(score.value);
      expect(row!.confidence).toBe(score.confidence);
      expect(row!.basis).toBe(score.basis);
      expect(row!.explanation).toBe(score.explanation);
    }
  });
});
