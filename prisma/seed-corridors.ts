// SEED PLACEHOLDERS — every corridor and route this inserts comes from
// content/corridors/*.md, all of which are marked reviewerName:
// "unverified-seed". A human must review the wording before this content is
// shown in production, even though every sourceUrl was fetched and confirmed
// to return HTTP 200 at seed-authoring time (see the verification log at the
// top of each .md file).
import type { PrismaClient } from '@prisma/client';
import { readCorridorContentFiles, encodeSourcePublishedAt } from '@/lib/corridor';

/**
 * Reads content/corridors/*.md and upserts a Corridor + its CorridorRoutes
 * for each one, keyed on (originCountry, destinationCountry) so re-running
 * this is safe. CorridorRoute rows have no natural unique key of their own,
 * so each corridor's routes are replaced wholesale on every run rather than
 * upserted individually — this keeps re-seeding idempotent without risking
 * duplicate or orphaned route rows.
 */
export async function seedCorridors(prisma: PrismaClient) {
  const contents = readCorridorContentFiles();

  for (const content of contents) {
    const corridor = await prisma.corridor.upsert({
      where: {
        originCountry_destinationCountry: {
          originCountry: content.origin,
          destinationCountry: content.destination,
        },
      },
      update: {
        status: 'covered',
        lastReviewedAt: new Date(content.lastReviewedAt),
        reviewerName: content.reviewerName,
      },
      create: {
        originCountry: content.origin,
        destinationCountry: content.destination,
        status: 'covered',
        lastReviewedAt: new Date(content.lastReviewedAt),
        reviewerName: content.reviewerName,
      },
    });

    await prisma.corridorRoute.deleteMany({ where: { corridorId: corridor.id } });

    for (const route of content.routes) {
      await prisma.corridorRoute.create({
        data: {
          corridorId: corridor.id,
          routeName: route.routeName,
          summary: route.summary,
          requirementsText: route.requirementsText,
          sourceUrl: route.sourceUrl,
          sourcePublishedAt: encodeSourcePublishedAt(route.sourcePublishedAt),
          effectiveFrom: new Date(route.effectiveFrom),
          effectiveTo: route.effectiveTo ? new Date(route.effectiveTo) : null,
        },
      });
    }

    console.log(
      `Seeded corridor ${content.origin}->${content.destination} with ${content.routes.length} route(s)`
    );
  }

  return contents.length;
}
