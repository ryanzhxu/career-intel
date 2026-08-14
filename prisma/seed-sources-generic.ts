/**
 * Seeds the Source table with the generic connector entry.
 * Uses upsert to be safe for re-runs.
 * Disabled by default — it does nothing until an operator configures a source.
 */
export async function seedSourceGeneric(prisma: any) {
  const source = await prisma.source.upsert({
    where: { key: 'generic' },
    update: {
      displayName: 'Generic Feed Adapter',
      authBasis: 'public-api',
      baseUrl: null,
      enabled: false,
    },
    create: {
      key: 'generic',
      displayName: 'Generic Feed Adapter',
      authBasis: 'public-api',
      baseUrl: null,
      enabled: false,
    },
  });

  console.log(`Seeded Generic Feed Adapter source: ${source.id}`);
  return source;
}
