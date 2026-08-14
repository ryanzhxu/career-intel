/**
 * Seeds the Source table with the USAJOBS connector entry.
 * Uses upsert to be safe for re-runs.
 */
export async function seedSourceUsajobs(prisma: any) {
  const source = await prisma.source.upsert({
    where: { key: 'usajobs' },
    update: {
      displayName: 'USAJOBS',
      authBasis: 'api-key',
      baseUrl: 'https://data.usajobs.gov',
      enabled: true,
    },
    create: {
      key: 'usajobs',
      displayName: 'USAJOBS',
      authBasis: 'api-key',
      baseUrl: 'https://data.usajobs.gov',
      enabled: true,
    },
  });

  console.log(`Seeded USAJOBS source: ${source.id}`);
  return source;
}
