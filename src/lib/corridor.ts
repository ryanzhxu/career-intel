// Corridor content model — immigration guidance by origin/destination country pair.
//
// SAFETY RULE FOR THIS FILE AND EVERYTHING IT READS: a corridor is either
// backed by a real, fetched, 200-verified official source, or it does not
// exist. There is no "best effort" guidance. See content/corridors/*.md for
// the verification log behind each route this loads.
import type { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
import path from 'node:path';
import { db as defaultDb } from '@/lib/db';

/** A corridor is "stale" once its last human review is older than this many days. */
export const STALE_AFTER_DAYS = 180;

/**
 * prisma/schema.prisma is a FROZEN file and defines CorridorRoute.sourcePublishedAt
 * as a non-nullable DateTime. Some verified official source pages show no visible
 * publish/update date, and inventing one is exactly the failure this content model
 * exists to prevent. So: content files may legitimately record sourcePublishedAt as
 * null, and the DB layer maps that to this unmistakable sentinel (the Unix epoch —
 * never a plausible real date) instead. Every read path in this file translates the
 * sentinel back to `null` before returning data, so no caller ever sees a fabricated
 * date. This is a workaround for a schema it is out of scope to change; a follow-up
 * migration should make the column nullable and remove this sentinel.
 */
export const UNKNOWN_SOURCE_PUBLISHED_AT = new Date(0);

function encodeSourcePublishedAt(value: string | null): Date {
  return value === null ? UNKNOWN_SOURCE_PUBLISHED_AT : new Date(value);
}

function decodeSourcePublishedAt(value: Date): string | null {
  return value.getTime() === UNKNOWN_SOURCE_PUBLISHED_AT.getTime() ? null : value.toISOString();
}

export type CorridorStatus = 'covered' | 'stale' | 'not-covered';

export interface CorridorRouteView {
  id: string;
  routeName: string;
  summary: string;
  requirementsText: string;
  sourceUrl: string;
  sourcePublishedAt: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface CorridorView {
  id: string;
  originCountry: string;
  destinationCountry: string;
  lastReviewedAt: string;
  reviewerName: string;
}

export interface CorridorListItem extends CorridorView {
  status: Exclude<CorridorStatus, 'not-covered'>;
}

export interface GetCorridorResult {
  status: CorridorStatus;
  corridor?: CorridorView;
  routes: CorridorRouteView[];
}

/** Pure, boundary-inclusive: exactly STALE_AFTER_DAYS old is not yet stale. */
export function isStale(lastReviewedAt: Date): boolean {
  const ageMs = Date.now() - lastReviewedAt.getTime();
  const ageDays = ageMs / (1000 * 60 * 60 * 24);
  return ageDays > STALE_AFTER_DAYS;
}

function toRouteView(route: {
  id: string;
  routeName: string;
  summary: string;
  requirementsText: string;
  sourceUrl: string;
  sourcePublishedAt: Date;
  effectiveFrom: Date;
  effectiveTo: Date | null;
}): CorridorRouteView {
  return {
    id: route.id,
    routeName: route.routeName,
    summary: route.summary,
    requirementsText: route.requirementsText,
    sourceUrl: route.sourceUrl,
    sourcePublishedAt: decodeSourcePublishedAt(route.sourcePublishedAt),
    effectiveFrom: route.effectiveFrom.toISOString(),
    effectiveTo: route.effectiveTo ? route.effectiveTo.toISOString() : null,
  };
}

/**
 * Look up guidance for one origin/destination pair.
 *
 * - No matching Corridor row -> 'not-covered', routes: [], no corridor object.
 *   This is the honest default for every pair we have not verified.
 * - Matching row whose lastReviewedAt is stale -> 'stale' (routes still
 *   returned so a caller can show them labeled as stale; it is a UI decision,
 *   not this function's, whether to hide them).
 * - Otherwise -> 'covered'.
 *
 * Status here is always computed from lastReviewedAt at read time — never
 * read from the Corridor.status column — because staleness changes with the
 * clock, not with writes to the row.
 */
export async function getCorridor(
  db: PrismaClient = defaultDb,
  originCountry: string,
  destinationCountry: string
): Promise<GetCorridorResult> {
  const corridor = await db.corridor.findUnique({
    where: {
      originCountry_destinationCountry: { originCountry, destinationCountry },
    },
    include: { routes: true },
  });

  if (!corridor) {
    return { status: 'not-covered', routes: [] };
  }

  const status: CorridorStatus = isStale(corridor.lastReviewedAt) ? 'stale' : 'covered';

  return {
    status,
    corridor: {
      id: corridor.id,
      originCountry: corridor.originCountry,
      destinationCountry: corridor.destinationCountry,
      lastReviewedAt: corridor.lastReviewedAt.toISOString(),
      reviewerName: corridor.reviewerName,
    },
    routes: corridor.routes.map(toRouteView),
  };
}

/** Every corridor that has any data at all, with its live (computed) status — so the UI can tell users honestly what is and is not available. */
export async function listCoveredCorridors(db: PrismaClient = defaultDb): Promise<CorridorListItem[]> {
  const corridors = await db.corridor.findMany({
    orderBy: [{ originCountry: 'asc' }, { destinationCountry: 'asc' }],
  });

  return corridors.map((corridor) => ({
    id: corridor.id,
    originCountry: corridor.originCountry,
    destinationCountry: corridor.destinationCountry,
    lastReviewedAt: corridor.lastReviewedAt.toISOString(),
    reviewerName: corridor.reviewerName,
    status: isStale(corridor.lastReviewedAt) ? 'stale' : 'covered',
  }));
}

// =============================================================
// Content file loading — shared by prisma/seed-corridors.ts and
// src/lib/__tests__/corridor.test.ts, so the test can assert every route in
// every content file (not just the ones the seed happens to insert) has a
// real sourceUrl and routeName.
// =============================================================

export interface CorridorContentRoute {
  routeName: string;
  summary: string;
  requirementsText: string;
  sourceUrl: string;
  sourcePublishedAt: string | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
}

export interface CorridorContent {
  origin: string;
  destination: string;
  lastReviewedAt: string;
  reviewerName: string;
  routes: CorridorContentRoute[];
  /** Which .md file this came from, for error messages. */
  file: string;
}

export const CORRIDOR_CONTENT_DIR = path.join(process.cwd(), 'content', 'corridors');

/**
 * Parses a corridor .md file. Front matter is a JSON object between a pair of
 * `---` fence lines (plain JSON, not YAML, so this needs no parsing library
 * and no ambiguity about how an array of route objects is represented).
 * Anything before the opening fence (e.g. an HTML comment with a verification
 * log) or after the closing fence (reviewer notes) is documentation and is
 * ignored here.
 */
export function parseCorridorContent(fileText: string, fileName: string): CorridorContent {
  const match = fileText.match(/---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) {
    throw new Error(`${fileName}: no --- fenced front matter block found`);
  }
  const data = JSON.parse(match[1]) as Omit<CorridorContent, 'file'>;
  return { ...data, file: fileName };
}

/** Reads and parses every corridor content file. Throws if the directory is missing or a file fails to parse — a broken seed file should fail loudly, not silently ship fewer corridors. */
export function readCorridorContentFiles(dir: string = CORRIDOR_CONTENT_DIR): CorridorContent[] {
  const fileNames = fs.readdirSync(dir).filter((name) => name.endsWith('.md'));
  return fileNames.map((name) => {
    const text = fs.readFileSync(path.join(dir, name), 'utf-8');
    return parseCorridorContent(text, name);
  });
}

export { encodeSourcePublishedAt };
