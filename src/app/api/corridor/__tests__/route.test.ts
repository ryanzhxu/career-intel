import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import { GET } from '../route';
import { CorridorResponseSchema } from '@/lib/contracts/corridor';

function createMockRequest(params: Record<string, string>): Request {
  const searchParams = new URLSearchParams(params);
  const url = `http://localhost/api/corridor?${searchParams.toString()}`;
  return new Request(url);
}

async function seedCorridor(opts: {
  originCountry: string;
  destinationCountry: string;
  lastReviewedAt: Date;
  reviewerName: string;
  routeCount?: number;
}) {
  const corridor = await db.corridor.create({
    data: {
      originCountry: opts.originCountry,
      destinationCountry: opts.destinationCountry,
      status: 'covered',
      lastReviewedAt: opts.lastReviewedAt,
      reviewerName: opts.reviewerName,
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

describe('GET /api/corridor', () => {
  beforeEach(async () => {
    await db.corridorRoute.deleteMany({});
    await db.corridor.deleteMany({});
  });

  it('returns 200 with status "covered" for HK->SG with at least 1 route', async () => {
    await seedCorridor({
      originCountry: 'HK',
      destinationCountry: 'SG',
      lastReviewedAt: new Date('2026-08-13'),
      reviewerName: 'test-reviewer',
      routeCount: 2,
    });

    const request = createMockRequest({ originCountry: 'HK', destinationCountry: 'SG' });
    const response = await GET(request);

    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data.status).toBe('covered');
    expect(data.originCountry).toBe('HK');
    expect(data.destinationCountry).toBe('SG');
    expect(data.routes.length).toBeGreaterThanOrEqual(1);
    expect(data.lastReviewedAt).toBe('2026-08-13T00:00:00.000Z');
    expect(data.reviewerName).toBe('test-reviewer');
  });

  it('returns 200 with status "not-covered" for unseeded pair (US->FR) with empty routes array', async () => {
    const request = createMockRequest({ originCountry: 'US', destinationCountry: 'FR' });
    const response = await GET(request);

    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data.status).toBe('not-covered');
    expect(data.originCountry).toBe('US');
    expect(data.destinationCountry).toBe('FR');
    expect(data.routes).toEqual([]);
    // For not-covered, these should be empty strings
    expect(data.lastReviewedAt).toBe('');
    expect(data.reviewerName).toBe('');
  });

  it('returns 400 when originCountry is missing', async () => {
    const request = createMockRequest({ destinationCountry: 'SG' });
    const response = await GET(request);

    expect(response.status).toBe(400);

    const data = await response.json();
    expect(data.error).toBeDefined();
  });

  it('returns 400 when destinationCountry is missing', async () => {
    const request = createMockRequest({ originCountry: 'HK' });
    const response = await GET(request);

    expect(response.status).toBe(400);

    const data = await response.json();
    expect(data.error).toBeDefined();
  });

  it('returns 400 when both parameters are missing', async () => {
    const request = createMockRequest({});
    const response = await GET(request);

    expect(response.status).toBe(400);
  });

  it('response validates against CorridorResponseSchema for covered corridor', async () => {
    await seedCorridor({
      originCountry: 'IN',
      destinationCountry: 'DE',
      lastReviewedAt: new Date('2026-08-13'),
      reviewerName: 'test-reviewer',
    });

    const request = createMockRequest({ originCountry: 'IN', destinationCountry: 'DE' });
    const response = await GET(request);

    const data = await response.json();
    const validation = CorridorResponseSchema.safeParse(data);

    expect(validation.success).toBe(true);
    if (validation.success) {
      expect(validation.data.status).toBe('covered');
      expect(validation.data.originCountry).toBe('IN');
    }
  });

  it('response validates against CorridorResponseSchema for not-covered corridor', async () => {
    const request = createMockRequest({ originCountry: 'XX', destinationCountry: 'YY' });
    const response = await GET(request);

    const data = await response.json();
    const validation = CorridorResponseSchema.safeParse(data);

    expect(validation.success).toBe(true);
    if (validation.success) {
      expect(validation.data.status).toBe('not-covered');
      expect(validation.data.originCountry).toBe('XX');
      expect(validation.data.routes).toEqual([]);
    }
  });

  it('returns multiple routes when multiple routes exist', async () => {
    await seedCorridor({
      originCountry: 'BR',
      destinationCountry: 'PT',
      lastReviewedAt: new Date('2026-08-13'),
      reviewerName: 'test-reviewer',
      routeCount: 3,
    });

    const request = createMockRequest({ originCountry: 'BR', destinationCountry: 'PT' });
    const response = await GET(request);

    const data = await response.json();
    expect(data.routes.length).toBe(3);
    expect(data.routes[0].routeName).toBe('Test route 0');
    expect(data.routes[0].sourceUrl).toBe('https://example.gov/test-route-0');
  });

  it('preserves a null sourcePublishedAt as null, never coerced to a placeholder', async () => {
    const corridor = await db.corridor.create({
      data: {
        originCountry: 'XX',
        destinationCountry: 'YY',
        status: 'covered',
        lastReviewedAt: new Date('2026-08-13'),
        reviewerName: 'test-reviewer',
      },
    });

    await db.corridorRoute.create({
      data: {
        corridorId: corridor.id,
        routeName: 'Route with no date',
        summary: 'Test summary',
        requirementsText: 'Test requirement',
        sourceUrl: 'https://example.gov/test',
        sourcePublishedAt: null, // No visible date on source page
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
      },
    });

    const request = createMockRequest({ originCountry: 'XX', destinationCountry: 'YY' });
    const response = await GET(request);

    const data = await response.json();
    // null means "no publish date was visible on the source page" — a real
    // state. Coercing it to '' would fabricate a false sense of a checked-
    // and-empty field rather than an honestly-unknown one.
    expect(data.routes[0].sourcePublishedAt).toBeNull();
  });
});
