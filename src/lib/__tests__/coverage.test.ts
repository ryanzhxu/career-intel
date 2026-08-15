import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import {
  writeCoverageLog,
  formatCoverageSummary,
  getCoverageForRun,
  DISCLAIMER_VERSION,
} from '@/lib/coverage';
import type { AuthBasis, FetchMeta } from '@/lib/types';

describe('Coverage Log', () => {
  let tenantId: string;
  let savedSearchId: string;
  let searchRunId: string;

  beforeEach(async () => {
    // Clean up test data
    await db.coverageLog.deleteMany({});
    await db.sourceQuery.deleteMany({});
    await db.searchRun.deleteMany({});
    await db.savedSearch.deleteMany({});
    await db.source.deleteMany({});
    await db.user.deleteMany({});
    await db.tenant.deleteMany({});

    // Create test tenant
    const tenant = await db.tenant.create({
      data: { name: 'Test Tenant' },
    });
    tenantId = tenant.id;

    // Create test user
    const user = await db.user.create({
      data: {
        tenantId,
        email: 'test@example.com',
      },
    });

    // Create saved search
    const savedSearch = await db.savedSearch.create({
      data: {
        tenantId,
        userId: user.id,
        name: 'Test Search',
        mode: 'local',
        criteria: { keywords: ['engineer'] },
        refreshCadence: 'weekly',
      },
    });
    savedSearchId = savedSearch.id;

    // Create search run
    const searchRun = await db.searchRun.create({
      data: {
        tenantId,
        savedSearchId,
        status: 'completed',
        startedAt: new Date(),
        finishedAt: new Date(),
      },
    });
    searchRunId = searchRun.id;
  });

  it('writes one CoverageLog per SearchRun', async () => {
    const meta1: FetchMeta = {
      queriesIssued: 2,
      itemsReturned: 10,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:00:00Z').toISOString(),
      blindSpots: ['Greenhouse only covers specific boards'],
    };

    await writeCoverageLog(db, {
      tenantId,
      searchRunId,
      results: [
        {
          sourceKey: 'greenhouse',
          sourceDisplayName: 'Greenhouse',
          authBasis: 'public-api' as AuthBasis,
          meta: meta1,
        },
      ],
    });

    const logs = await db.coverageLog.findMany({
      where: { searchRunId },
    });

    expect(logs).toHaveLength(1);
    expect(logs[0].searchRunId).toBe(searchRunId);
    expect(logs[0].queriesIssued).toBe(2);
    expect(logs[0].listingsRetrieved).toBe(10);
  });

  it('aggregates queriesIssued as SUM across sources', async () => {
    const meta1: FetchMeta = {
      queriesIssued: 2,
      itemsReturned: 10,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:00:00Z').toISOString(),
      blindSpots: [],
    };

    const meta2: FetchMeta = {
      queriesIssued: 3,
      itemsReturned: 15,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:01:00Z').toISOString(),
      blindSpots: [],
    };

    const meta3: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 5,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:02:00Z').toISOString(),
      blindSpots: [],
    };

    await writeCoverageLog(db, {
      tenantId,
      searchRunId,
      results: [
        {
          sourceKey: 'greenhouse',
          sourceDisplayName: 'Greenhouse',
          authBasis: 'public-api' as AuthBasis,
          meta: meta1,
        },
        {
          sourceKey: 'lever',
          sourceDisplayName: 'Lever',
          authBasis: 'public-api' as AuthBasis,
          meta: meta2,
        },
        {
          sourceKey: 'usajobs',
          sourceDisplayName: 'USAJOBS',
          authBasis: 'api-key' as AuthBasis,
          meta: meta3,
        },
      ],
    });

    const log = await db.coverageLog.findUnique({
      where: { searchRunId },
    });

    expect(log?.queriesIssued).toBe(2 + 3 + 1);
    expect(log?.listingsRetrieved).toBe(10 + 15 + 5);
  });

  it('deduplicates and preserves order of blindSpots', async () => {
    const meta1: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 5,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:00:00Z').toISOString(),
      blindSpots: [
        'Duplicate blind spot',
        'Greenhouse only covers specific boards',
      ],
    };

    const meta2: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 3,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:01:00Z').toISOString(),
      blindSpots: ['Duplicate blind spot', 'Lever has rate limiting'],
    };

    await writeCoverageLog(db, {
      tenantId,
      searchRunId,
      results: [
        {
          sourceKey: 'greenhouse',
          sourceDisplayName: 'Greenhouse',
          authBasis: 'public-api' as AuthBasis,
          meta: meta1,
        },
        {
          sourceKey: 'lever',
          sourceDisplayName: 'Lever',
          authBasis: 'public-api' as AuthBasis,
          meta: meta2,
        },
      ],
    });

    const log = await db.coverageLog.findUnique({
      where: { searchRunId },
    });

    const blindSpotsWrapper = log?.blindSpots as { spots?: string[] } | undefined;
    const blindSpots = blindSpotsWrapper?.spots ?? [];
    expect(blindSpots).toHaveLength(3);
    expect(blindSpots).toEqual([
      'Duplicate blind spot',
      'Greenhouse only covers specific boards',
      'Lever has rate limiting',
    ]);
  });

  it('records failed sources as blind spots', async () => {
    const meta1: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 5,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:00:00Z').toISOString(),
      blindSpots: [],
    };

    await writeCoverageLog(db, {
      tenantId,
      searchRunId,
      results: [
        {
          sourceKey: 'greenhouse',
          sourceDisplayName: 'Greenhouse',
          authBasis: 'public-api' as AuthBasis,
          meta: meta1,
        },
        {
          sourceKey: 'usajobs',
          sourceDisplayName: 'USAJOBS',
          authBasis: 'api-key' as AuthBasis,
          meta: null,
        },
      ],
    });

    const log = await db.coverageLog.findUnique({
      where: { searchRunId },
    });

    const blindSpotsWrapper = log?.blindSpots as { spots?: string[] } | undefined;
    const blindSpots = blindSpotsWrapper?.spots ?? [];
    expect(blindSpots).toContain(
      'USAJOBS could not be searched (source connector error).'
    );
  });

  it('formatCoverageSummary names every source with timestamp', async () => {
    const meta1: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 5,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:14:30Z').toISOString(),
      blindSpots: [],
    };

    const meta2: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 3,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:15:45Z').toISOString(),
      blindSpots: [],
    };

    await writeCoverageLog(db, {
      tenantId,
      searchRunId,
      results: [
        {
          sourceKey: 'greenhouse',
          sourceDisplayName: 'Greenhouse',
          authBasis: 'public-api' as AuthBasis,
          meta: meta1,
        },
        {
          sourceKey: 'lever',
          sourceDisplayName: 'Lever',
          authBasis: 'public-api' as AuthBasis,
          meta: meta2,
        },
      ],
    });

    const log = await db.coverageLog.findUnique({
      where: { searchRunId },
    });

    const summary = formatCoverageSummary(log!);

    expect(summary).toContain('Greenhouse');
    expect(summary).toContain('Lever');
    expect(summary).toContain('09:14');
    expect(summary).toContain('09:15');
    expect(summary).toContain('5 listing');
    expect(summary).toContain('3 listing');
  });

  it('CRITICAL: formatCoverageSummary never claims broad coverage', async () => {
    const meta: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 10,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:00:00Z').toISOString(),
      blindSpots: [],
    };

    await writeCoverageLog(db, {
      tenantId,
      searchRunId,
      results: [
        {
          sourceKey: 'greenhouse',
          sourceDisplayName: 'Greenhouse',
          authBasis: 'public-api' as AuthBasis,
          meta,
        },
      ],
    });

    const log = await db.coverageLog.findUnique({
      where: { searchRunId },
    });

    const summary = formatCoverageSummary(log!);

    // This regex matches any of: all, every, comprehensive, complete, entire
    // as whole words, case-insensitive
    const overClaimingPattern = /\b(all|every|comprehensive|complete|entire)\b/i;

    expect(summary).not.toMatch(overClaimingPattern);
  });

  it('writes a log even with zero successful sources', async () => {
    await writeCoverageLog(db, {
      tenantId,
      searchRunId,
      results: [
        {
          sourceKey: 'greenhouse',
          sourceDisplayName: 'Greenhouse',
          authBasis: 'public-api' as AuthBasis,
          meta: null,
        },
        {
          sourceKey: 'lever',
          sourceDisplayName: 'Lever',
          authBasis: 'public-api' as AuthBasis,
          meta: null,
        },
      ],
    });

    const log = await db.coverageLog.findUnique({
      where: { searchRunId },
    });

    expect(log).toBeDefined();
    expect(log?.listingsRetrieved).toBe(0);
    expect(log?.queriesIssued).toBe(0);

    const blindSpotsWrapper = log?.blindSpots as { spots?: string[] } | undefined;
    const blindSpots = blindSpotsWrapper?.spots ?? [];
    expect(blindSpots).toHaveLength(2);
    expect(blindSpots).toContain(
      'Greenhouse could not be searched (source connector error).'
    );
    expect(blindSpots).toContain(
      'Lever could not be searched (source connector error).'
    );

    const summary = formatCoverageSummary(log!);
    expect(summary).toContain('No sources were searched successfully');
  });

  it('getCoverageForRun respects tenant boundaries', async () => {
    const meta: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 5,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:00:00Z').toISOString(),
      blindSpots: [],
    };

    await writeCoverageLog(db, {
      tenantId,
      searchRunId,
      results: [
        {
          sourceKey: 'greenhouse',
          sourceDisplayName: 'Greenhouse',
          authBasis: 'public-api' as AuthBasis,
          meta,
        },
      ],
    });

    // Should return log for correct tenant
    const logForCorrectTenant = await getCoverageForRun(db, tenantId, searchRunId);
    expect(logForCorrectTenant).toBeDefined();

    // Should return null for wrong tenant
    const otherTenant = await db.tenant.create({
      data: { name: 'Other Tenant' },
    });
    const logForWrongTenant = await getCoverageForRun(
      db,
      otherTenant.id,
      searchRunId
    );
    expect(logForWrongTenant).toBeNull();
  });

  it('includes disclaimer version in coverage log', async () => {
    const meta: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 5,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:00:00Z').toISOString(),
      blindSpots: [],
    };

    await writeCoverageLog(db, {
      tenantId,
      searchRunId,
      results: [
        {
          sourceKey: 'greenhouse',
          sourceDisplayName: 'Greenhouse',
          authBasis: 'public-api' as AuthBasis,
          meta,
        },
      ],
    });

    const log = await db.coverageLog.findUnique({
      where: { searchRunId },
    });

    expect(log?.disclaimerVersion).toBe(DISCLAIMER_VERSION);
    expect(DISCLAIMER_VERSION).toBe('v1');
  });

  it('builds accurate authBasisSummary', async () => {
    const meta1: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 5,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:00:00Z').toISOString(),
      blindSpots: [],
    };

    const meta2: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 3,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:01:00Z').toISOString(),
      blindSpots: [],
    };

    const meta3: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 7,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:02:00Z').toISOString(),
      blindSpots: [],
    };

    await writeCoverageLog(db, {
      tenantId,
      searchRunId,
      results: [
        {
          sourceKey: 'greenhouse',
          sourceDisplayName: 'Greenhouse',
          authBasis: 'public-api' as AuthBasis,
          meta: meta1,
        },
        {
          sourceKey: 'lever',
          sourceDisplayName: 'Lever',
          authBasis: 'public-api' as AuthBasis,
          meta: meta2,
        },
        {
          sourceKey: 'usajobs',
          sourceDisplayName: 'USAJOBS',
          authBasis: 'api-key' as AuthBasis,
          meta: meta3,
        },
      ],
    });

    const log = await db.coverageLog.findUnique({
      where: { searchRunId },
    });

    expect(log?.authBasisSummary).toContain('2 public API sources');
    expect(log?.authBasisSummary).toContain('1 api-key source');
  });

  it('formatCoverageSummary includes disclaimer', async () => {
    const meta: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 5,
      rateLimited: false,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:00:00Z').toISOString(),
      blindSpots: [],
    };

    await writeCoverageLog(db, {
      tenantId,
      searchRunId,
      results: [
        {
          sourceKey: 'greenhouse',
          sourceDisplayName: 'Greenhouse',
          authBasis: 'public-api' as AuthBasis,
          meta,
        },
      ],
    });

    const log = await db.coverageLog.findUnique({
      where: { searchRunId },
    });

    const summary = formatCoverageSummary(log!);

    expect(summary).toContain(
      'This search covered the named sources listed above at the times shown.'
    );
    expect(summary).toContain(
      'It did not search job sources beyond those listed.'
    );
  });

  it('formatCoverageSummary shows rate limit and truncation flags', async () => {
    const metaRateLimited: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 5,
      rateLimited: true,
      truncated: false,
      fetchedAt: new Date('2026-08-13T09:00:00Z').toISOString(),
      blindSpots: [],
    };

    const metaTruncated: FetchMeta = {
      queriesIssued: 1,
      itemsReturned: 100,
      rateLimited: false,
      truncated: true,
      fetchedAt: new Date('2026-08-13T09:01:00Z').toISOString(),
      blindSpots: [],
    };

    await writeCoverageLog(db, {
      tenantId,
      searchRunId,
      results: [
        {
          sourceKey: 'greenhouse',
          sourceDisplayName: 'Greenhouse',
          authBasis: 'public-api' as AuthBasis,
          meta: metaRateLimited,
        },
        {
          sourceKey: 'lever',
          sourceDisplayName: 'Lever',
          authBasis: 'public-api' as AuthBasis,
          meta: metaTruncated,
        },
      ],
    });

    const log = await db.coverageLog.findUnique({
      where: { searchRunId },
    });

    const summary = formatCoverageSummary(log!);

    expect(summary).toContain('(rate limited)');
    expect(summary).toContain('(results truncated at limit)');
  });
});
