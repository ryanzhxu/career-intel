/**
 * Seeds the Source table with the Greenhouse connector entry.
 * Uses upsert to be safe for re-runs.
 */
export async function seedSources(prisma: any) {
  const source = await prisma.source.upsert({
    where: { key: 'greenhouse' },
    update: {
      displayName: 'Greenhouse',
      authBasis: 'public-api',
      baseUrl: 'https://boards-api.greenhouse.io',
      enabled: true,
    },
    create: {
      key: 'greenhouse',
      displayName: 'Greenhouse',
      authBasis: 'public-api',
      baseUrl: 'https://boards-api.greenhouse.io',
      enabled: true,
    },
  });

  console.log(`Seeded Greenhouse source: ${source.id}`);
  return source;
}
