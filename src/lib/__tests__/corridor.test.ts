import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import {
  getCorridor,
  listCoveredCorridors,
  isStale,
  STALE_AFTER_DAYS,
  readCorridorContentFiles,
} from '@/lib/corridor';

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function createCorridor(opts: {
  originCountry: string;
  destinationCountry: string;
  lastReviewedAt: Date;
  routeCount?: number;
}) {
  const corridor = await db.corridor.create({
    data: {
      originCountry: opts.originCountry,
      destinationCountry: opts.destinationCountry,
      status: 'covered',
      lastReviewedAt: opts.lastReviewedAt,
      reviewerName: 'test-reviewer',
    },
  });

  const routeCount = opts.routeCount ?? 1;
  for (let i = 0; i < routeCount; i++) {
    await db.corridorRoute.create({
      data: {
        corridorId: corridor.id,
        routeName: `Test route ${i}`,
        summary: 'Test summary',
        requirementsText: 'Test requirement',
        sourceUrl: `https://example.gov/test-route-${i}`,
        sourcePublishedAt: new Date('2026-01-01'),
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
      },
    });
  }

  return corridor;
}

describe('isStale', () => {
  it('is false at exactly 179 days', () => {
    expect(isStale(daysAgo(179))).toBe(false);
  });

  it('is true at exactly 181 days', () => {
    expect(isStale(daysAgo(181))).toBe(true);
  });

  it(`STALE_AFTER_DAYS is 180`, () => {
    expect(STALE_AFTER_DAYS).toBe(180);
  });
});

describe('getCorridor', () => {
  beforeEach(async () => {
    await db.corridorRoute.deleteMany({});
    await db.corridor.deleteMany({});
  });

  it('a covered corridor returns >=1 route, and every route has a non-empty sourceUrl', async () => {
    await createCorridor({
      originCountry: 'HK',
      destinationCountry: 'SG',
      lastReviewedAt: daysAgo(10),
      routeCount: 2,
    });

    const result = await getCorridor(db, 'HK', 'SG');

    expect(result.status).toBe('covered');
    expect(result.routes.length).toBeGreaterThanOrEqual(1);
    for (const route of result.routes) {
      expect(route.sourceUrl).toBeTruthy();
      expect(route.sourceUrl.length).toBeGreaterThan(0);
    }
  });

  it("getCorridor('FR', 'JP') is not-covered, with no routes and no guidance", async () => {
    const result = await getCorridor(db, 'FR', 'JP');

    expect(result.status).toBe('not-covered');
    expect(result.routes).toEqual([]);
    expect(result.corridor).toBeUndefined();
  });

  it('lastReviewedAt 200 days ago is stale', async () => {
    await createCorridor({
      originCountry: 'IN',
      destinationCountry: 'DE',
      lastReviewedAt: daysAgo(200),
    });

    const result = await getCorridor(db, 'IN', 'DE');

    expect(result.status).toBe('stale');
  });

  it('lastReviewedAt 10 days ago is covered', async () => {
    await createCorridor({
      originCountry: 'NG',
      destinationCountry: 'UK',
      lastReviewedAt: daysAgo(10),
    });

    const result = await getCorridor(db, 'NG', 'UK');

    expect(result.status).toBe('covered');
  });

  it('a route with no visible sourcePublishedAt on its content page decodes back to null, never a fabricated date', async () => {
    const corridor = await db.corridor.create({
      data: {
        originCountry: 'BR',
        destinationCountry: 'PT',
        status: 'covered',
        lastReviewedAt: daysAgo(1),
        reviewerName: 'test-reviewer',
      },
    });
    await db.corridorRoute.create({
      data: {
        corridorId: corridor.id,
        routeName: 'Test route with unknown date',
        summary: 'Test summary',
        requirementsText: 'Test requirement',
        sourceUrl: 'https://example.gov/test',
        // No visible publication date on the source page. Stored as a real
        // null now that the column is nullable — never a placeholder date.
        sourcePublishedAt: null,
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
      },
    });

    const result = await getCorridor(db, 'BR', 'PT');

    expect(result.routes[0].sourcePublishedAt).toBeNull();
  });
});

describe('listCoveredCorridors', () => {
  beforeEach(async () => {
    await db.corridorRoute.deleteMany({});
    await db.corridor.deleteMany({});
  });

  it('lists what is available, with a live status per corridor', async () => {
    await createCorridor({ originCountry: 'HK', destinationCountry: 'AU', lastReviewedAt: daysAgo(5) });
    await createCorridor({ originCountry: 'PH', destinationCountry: 'CA', lastReviewedAt: daysAgo(200) });

    const list = await listCoveredCorridors(db);

    expect(list).toHaveLength(2);
    const au = list.find((c) => c.destinationCountry === 'AU');
    const ca = list.find((c) => c.destinationCountry === 'CA');
    expect(au?.status).toBe('covered');
    expect(ca?.status).toBe('stale');
  });
});

// This does NOT touch the DB — it statically checks the source-of-truth
// content files in content/corridors/*.md. It exists so that if someone
// later adds a route to a corridor file without a real sourceUrl, the test
// suite fails loudly instead of silently shipping unsourced guidance.
describe('corridor content files', () => {
  it('every route in every corridor content file has a real https sourceUrl and a non-empty routeName', () => {
    const contents = readCorridorContentFiles();

    expect(contents.length).toBeGreaterThan(0);

    for (const content of contents) {
      expect(content.routes.length).toBeGreaterThan(0);
      for (const route of content.routes) {
        expect(route.routeName).toBeTruthy();
        expect(route.routeName.trim().length).toBeGreaterThan(0);
        expect(route.sourceUrl).toMatch(/^https:\/\//);
      }
    }
  });
});
