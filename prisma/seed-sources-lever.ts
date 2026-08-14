/**
 * Seeds the Source table with the Lever connector entry.
 * Uses upsert to be safe for re-runs.
 */
export async function seedSourceLever(prisma: any) {
  const source = await prisma.source.upsert({
    where: { key: 'lever' },
    update: {
      displayName: 'Lever',
      authBasis: 'public-api',
      baseUrl: 'https://api.lever.co',
      enabled: true,
    },
    create: {
      key: 'lever',
      displayName: 'Lever',
      authBasis: 'public-api',
      baseUrl: 'https://api.lever.co',
      enabled: true,
    },
  });

  console.log(`Seeded Lever source: ${source.id}`);
  return source;
}
