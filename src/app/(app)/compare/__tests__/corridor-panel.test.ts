/**
 * corridor-panel.tsx tests.
 *
 * 1. formatSourcePublishedAt is the pure function CorridorPanel actually
 *    renders through — tested directly against literal values, confirming
 *    hard rule 4: null must render "No publish date shown on source",
 *    never an empty string or a substitute date.
 * 2. The "real seeded data" and "not-covered" DONE WHEN checks are verified
 *    against the REAL content/corridors/*.md files via the REAL
 *    seedCorridors() (prisma/seed-corridors.ts) and the REAL GET
 *    /api/corridor route handler (src/app/api/corridor/route.ts) — not a
 *    hand-simulated response. This proves a real HK->SG route's sourceUrl
 *    round-trips from the actual content file through the actual API, and
 *    that BR->PT's actually-null sourcePublishedAt (see content/corridors/
 *    BR-PT.md) reaches the same formatter this component renders.
 */
import { describe, it, expect } from 'vitest';
import { db } from '@/lib/db';
import { seedCorridors } from '../../../../../prisma/seed-corridors';
import { readCorridorContentFiles } from '@/lib/corridor';
import { GET as corridorGET } from '@/app/api/corridor/route';
import { formatSourcePublishedAt } from '../corridor-panel';

describe('formatSourcePublishedAt', () => {
  it('renders the literal "No publish date shown on source" for null — never an empty string', () => {
    expect(formatSourcePublishedAt(null)).toBe('No publish date shown on source');
  });

  it('is never an empty string for null', () => {
    expect(formatSourcePublishedAt(null)).not.toBe('');
  });

  it('renders a real date string when one is present', () => {
    expect(formatSourcePublishedAt('2026-07-06')).toBe('Published 2026-07-06');
  });
});

function request(originCountry: string, destinationCountry: string): Request {
  const params = new URLSearchParams({ originCountry, destinationCountry });
  return new Request(`http://localhost/api/corridor?${params.toString()}`);
}

describe('GET /api/corridor with real seeded corridor content', () => {
  it("a real HK->SG route's sourceUrl and sourcePublishedAt round-trip from content/corridors/HK-SG.md through the real API", async () => {
    await seedCorridors(db);

    const fileContents = readCorridorContentFiles();
    const hkSgFile = fileContents.find((c) => c.origin === 'HK' && c.destination === 'SG');
    expect(hkSgFile).toBeDefined();
    const expectedRoute = hkSgFile!.routes[0];

    const response = await corridorGET(request('HK', 'SG'));
    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body.status).toBe('covered');
    const route = body.routes.find((r: { routeName: string }) => r.routeName === expectedRoute.routeName);
    expect(route).toBeDefined();
    // The real, previously HTTP-200-verified source URL from the content file (see DECISIONS.md
    // "Citation verification is mandatory") — not a URL invented for this test.
    expect(route.sourceUrl).toBe(expectedRoute.sourceUrl);
    expect(route.sourceUrl).toBe('https://www.mom.gov.sg/passes-and-permits/employment-pass');
    // encodeSourcePublishedAt/decodeSourcePublishedAt (src/lib/corridor.ts) round-trip the content
    // file's plain date through a DB Date column as a full ISO timestamp — same calendar date,
    // midnight UTC. The API's real output, not the content file's raw string, is what the
    // component actually receives and renders.
    expect(route.sourcePublishedAt).toBe('2026-07-06T00:00:00.000Z');
    expect(route.sourcePublishedAt.startsWith(expectedRoute.sourcePublishedAt as string)).toBe(true);

    // formatSourcePublishedAt renders this exact real value the same way the component would.
    expect(formatSourcePublishedAt(route.sourcePublishedAt)).toBe('Published 2026-07-06T00:00:00.000Z');
  });

  it('a corridor route whose content file has sourcePublishedAt: null renders the honest null-date text, not a substitute', async () => {
    await seedCorridors(db);

    const fileContents = readCorridorContentFiles();
    const brPtFile = fileContents.find((c) => c.origin === 'BR' && c.destination === 'PT');
    expect(brPtFile).toBeDefined();
    expect(brPtFile!.routes[0].sourcePublishedAt).toBeNull();

    const response = await corridorGET(request('BR', 'PT'));
    const body = await response.json();

    expect(body.routes[0].sourcePublishedAt).toBeNull();
    expect(formatSourcePublishedAt(body.routes[0].sourcePublishedAt)).toBe('No publish date shown on source');
  });

  it('an uncovered corridor pair returns the honest not-covered state, with no fabricated routes', async () => {
    await seedCorridors(db);

    const response = await corridorGET(request('ZZ', 'YY'));
    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body.status).toBe('not-covered');
    expect(body.routes).toEqual([]);
  });
});
