import type { PrismaClient } from '@prisma/client';
import { db as defaultDb } from '@/lib/db';
import { buildDedupeKey, preferCanonical, type DedupeKeyInput } from './dedupe';

/**
 * Normalized job listing input shape — all fields that go into a JobListing row,
 * excluding auto-generated and system fields (id, createdAt, updatedAt, canonicalSourceId).
 */
export interface JobListingInput {
  dedupeKey: string;
  title: string;
  companyName: string;
  locationText: string | null;
  countryCode: string | null;
  employmentType: string | null;
  seniority: string | null;
  descriptionText: string | null;
  postedAt: Date | null;
  lastSeenAt: Date;
  closedAt: Date | null;
  applyUrl: string | null;
}

/**
 * Parse a Greenhouse job payload into structured fields.
 * Greenhouse shape is documented in the fixtures.
 */
function parseGreenhouseJob(payload: unknown): Partial<JobListingInput> {
  const job = payload as Record<string, unknown>;

  // Extract location text from offices array, preferring the primary office
  let locationText: string | null = null;
  const offices = job.offices as Array<Record<string, unknown>> | undefined;
  if (offices && offices.length > 0) {
    const office = offices[0];
    locationText = (office.name as string) || null;
  }

  // Try location.name as fallback
  if (!locationText) {
    const location = job.location as Record<string, unknown> | undefined;
    if (location && location.name) {
      locationText = location.name as string;
    }
  }

  // Extract description from content field
  let descriptionText: string | null = null;
  if (job.content && typeof job.content === 'string') {
    // Strip HTML tags for a plain text version
    descriptionText = job.content.replace(/<[^>]*>/g, '').trim() || null;
  }

  // Extract posted date from first_published (Greenhouse provides ISO 8601)
  let postedAt: Date | null = null;
  if (job.first_published && typeof job.first_published === 'string') {
    const parsed = new Date(job.first_published);
    if (!isNaN(parsed.getTime())) {
      postedAt = parsed;
    }
  }

  return {
    title: (job.title as string) || 'Untitled Position',
    companyName: (job.company_name as string) || 'Unknown Company',
    locationText,
    countryCode: null, // Greenhouse location names are textual; we don't infer country codes
    employmentType: null, // Not provided by Greenhouse in this payload shape
    seniority: null, // Not inferred from title
    descriptionText,
    postedAt,
    lastSeenAt: new Date(),
    closedAt: null,
    applyUrl: (job.absolute_url as string) || null,
  };
}

/**
 * Normalize a raw job listing payload from a source into canonical JobListingInput shape.
 *
 * Rules:
 * - Handle Greenhouse shape (the primary connector)
 * - Fall back gracefully for unknown shapes
 * - ANY field the source did not provide stays null
 * - Never guess a country from a city (countryCode stays null unless explicitly present)
 * - Never infer seniority from a title
 * - Set lastSeenAt to now() automatically
 */
export function normalizeRawListing(
  raw: unknown,
  sourceKey: string
): JobListingInput {
  let parsed: Partial<JobListingInput>;

  switch (sourceKey) {
    case 'greenhouse':
      parsed = parseGreenhouseJob(raw);
      break;

    default:
      // Unknown source: extract only what we can safely assume from a generic shape
      const job = raw as Record<string, unknown>;
      parsed = {
        title: (job.title as string) || 'Untitled Position',
        companyName: (job.company_name as string) || 'Unknown Company',
        locationText: (job.location as string) || null,
        countryCode: null,
        employmentType: null,
        seniority: null,
        descriptionText: (job.description as string) || null,
        postedAt: job.posted_at
          ? new Date(job.posted_at as string)
          : null,
        lastSeenAt: new Date(),
        closedAt: null,
        applyUrl: (job.apply_url as string) || null,
      };
  }

  // Build dedupe key from normalized fields
  const dedupeKeyInput: DedupeKeyInput = {
    companyName: parsed.companyName || 'Unknown Company',
    title: parsed.title || 'Untitled Position',
    locationText: parsed.locationText,
    requisitionId: (raw as Record<string, unknown>)?.requisition_id as
      | string
      | undefined,
  };

  return {
    dedupeKey: buildDedupeKey(dedupeKeyInput),
    title: parsed.title || 'Untitled Position',
    companyName: parsed.companyName || 'Unknown Company',
    locationText: parsed.locationText ?? null,
    countryCode: parsed.countryCode ?? null,
    employmentType: parsed.employmentType ?? null,
    seniority: parsed.seniority ?? null,
    descriptionText: parsed.descriptionText ?? null,
    postedAt: parsed.postedAt ?? null,
    lastSeenAt: parsed.lastSeenAt || new Date(),
    closedAt: parsed.closedAt ?? null,
    applyUrl: parsed.applyUrl ?? null,
  };
}

/**
 * Upsert a job listing into the database, handling deduplication and source linking.
 *
 * Steps:
 * 1. Find existing JobListing by dedupeKey
 * 2. If absent: create it, create one ListingSourceLink
 * 3. If present:
 *    - Update lastSeenAt
 *    - Add a ListingSourceLink for this source if not already linked
 *    - Re-evaluate canonicalSourceId via preferCanonical
 *    - Never overwrite a non-null stored field with null from a weaker source
 *
 * @param db Prisma client instance
 * @param input Normalized listing data
 * @param sourceKey Source identifier (e.g., "greenhouse")
 * @param externalId ID from the source system
 * @param url URL to apply or view the job
 * @returns The JobListing ID
 */
export async function upsertListing(
  input: JobListingInput,
  sourceKey: string,
  externalId: string,
  url: string,
  db: PrismaClient = defaultDb
): Promise<string> {
  // Find the source
  const source = await db.source.findUniqueOrThrow({
    where: { key: sourceKey },
  });

  // Try to find existing listing by dedupeKey
  const existing = await db.jobListing.findUnique({
    where: { dedupeKey: input.dedupeKey },
    include: {
      canonicalSource: true,
      listingSourceLinks: true,
    },
  });

  if (!existing) {
    // Create new listing with this source as canonical
    const created = await db.jobListing.create({
      data: {
        dedupeKey: input.dedupeKey,
        canonicalSourceId: source.id,
        title: input.title,
        companyName: input.companyName,
        locationText: input.locationText,
        countryCode: input.countryCode,
        employmentType: input.employmentType,
        seniority: input.seniority,
        descriptionText: input.descriptionText,
        postedAt: input.postedAt,
        lastSeenAt: input.lastSeenAt,
        closedAt: input.closedAt,
        applyUrl: input.applyUrl,
        listingSourceLinks: {
          create: [
            {
              sourceId: source.id,
              externalId,
              url,
              firstSeenAt: new Date(),
              lastSeenAt: new Date(),
            },
          ],
        },
      },
    });

    return created.id;
  }

  // Listing exists: update and manage source links
  const updates: Record<string, unknown> = {
    lastSeenAt: input.lastSeenAt,
  };

  // Only update non-null fields from stronger sources.
  // If this source is weaker and the field is already set, don't overwrite.
  const weakerSource = preferCanonical(existing.canonicalSource, source) === existing.canonicalSource;

  if (!weakerSource) {
    // This source is canonical or equal priority; update all fields
    updates.title = input.title;
    updates.companyName = input.companyName;
    updates.locationText = input.locationText;
    updates.countryCode = input.countryCode;
    updates.employmentType = input.employmentType;
    updates.seniority = input.seniority;
    updates.descriptionText = input.descriptionText;
    if (input.postedAt !== null) {
      updates.postedAt = input.postedAt;
    }
    updates.applyUrl = input.applyUrl;
  } else {
    // This source is weaker; only update null fields
    if (!existing.title) updates.title = input.title;
    if (!existing.locationText) updates.locationText = input.locationText;
    if (!existing.countryCode) updates.countryCode = input.countryCode;
    if (!existing.employmentType) updates.employmentType = input.employmentType;
    if (!existing.seniority) updates.seniority = input.seniority;
    if (!existing.descriptionText) updates.descriptionText = input.descriptionText;
    if (!existing.postedAt && input.postedAt) updates.postedAt = input.postedAt;
    if (!existing.applyUrl) updates.applyUrl = input.applyUrl;
  }

  // Determine canonical source
  const newCanonical = preferCanonical(existing.canonicalSource, source);
  if (newCanonical.id !== existing.canonicalSourceId) {
    updates.canonicalSourceId = newCanonical.id;
  }

  // Check if this source is already linked
  const alreadyLinked = existing.listingSourceLinks.some(
    (link) => link.sourceId === source.id
  );

  if (alreadyLinked) {
    // Update existing link's lastSeenAt
    await db.listingSourceLink.updateMany({
      where: {
        jobListingId: existing.id,
        sourceId: source.id,
      },
      data: {
        lastSeenAt: new Date(),
      },
    });
  } else {
    // Create new link
    await db.listingSourceLink.create({
      data: {
        jobListingId: existing.id,
        sourceId: source.id,
        externalId,
        url,
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
      },
    });
  }

  // Update the listing
  const updated = await db.jobListing.update({
    where: { id: existing.id },
    data: updates,
  });

  return updated.id;
}

/**
 * Mark listings as closed if they have been absent from 2 CONSECUTIVE runs.
 *
 * FRESHNESS RULE: A listing missing from one run is NOT closed. Only after it has
 * been absent from 2 consecutive runs do we set closedAt.
 *
 * This prevents false positives from:
 * - Temporary source downtime
 * - Rate limiting on one run
 * - Single refresh lag in a multi-source search
 *
 * Implementation:
 * 1. Find the current run's previous two runs (ordered by startedAt, desc)
 * 2. If both runs had this search running, identify listings seen in neither
 * 3. Set closedAt on those listings
 *
 * Never delete a JobListing — it's referenced by OpportunityAssessment, etc.
 *
 * @param db Prisma client instance
 * @param seenListingIds IDs of listings found in this run
 * @param searchRunIds The current and previous SearchRun IDs (in order: current, prev1, prev2)
 */
export async function markDisappeared(
  seenListingIds: Set<string>,
  searchRunIds: string[],
  db: PrismaClient = defaultDb
): Promise<void> {
  if (searchRunIds.length < 3) {
    // Not enough historical data to confirm 2 consecutive misses
    return;
  }

  const [currentRunId, prevRunId1, prevRunId2] = searchRunIds;

  // Get all listings seen in prev2 and prev1 runs
  const seenInPrev1 = await db.opportunityAssessment.findMany({
    where: { searchRunId: prevRunId1 },
    select: { jobListingId: true },
  });

  const seenInPrev2 = await db.opportunityAssessment.findMany({
    where: { searchRunId: prevRunId2 },
    select: { jobListingId: true },
  });

  const seenInPrev1Set = new Set(seenInPrev1.map((a) => a.jobListingId));
  const seenInPrev2Set = new Set(seenInPrev2.map((a) => a.jobListingId));

  // Listings missing from BOTH prev1 and prev2 (2 consecutive runs) should be closed
  const toClose: string[] = [];
  for (const id of seenInPrev2Set) {
    if (!seenInPrev1Set.has(id) && !seenListingIds.has(id)) {
      toClose.push(id);
    }
  }

  if (toClose.length > 0) {
    await db.jobListing.updateMany({
      where: { id: { in: toClose } },
      data: { closedAt: new Date() },
    });
  }
}
