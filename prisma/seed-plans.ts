import { PrismaClient } from '@prisma/client';

export async function seedPlans(prisma: PrismaClient) {
  // Seed the three plans with their features as JSON
  const plans = [
    {
      key: 'free',
      displayName: 'Scan',
      features: {
        savedSearches: 1,
        refreshCadence: 'weekly',
        resultsPerRefresh: 25,
        modes: ['local'],
        corridors: 0,
        gates: 'basic',
        trackedItems: 20,
        evidenceTailoring: false,
        feasibilityPlanner: false,
        documentProvenance: false,
        historyRetentionDays: 30,
        exportDelete: true,
      },
    },
    {
      key: 'focus',
      displayName: 'Focus',
      features: {
        savedSearches: 3,
        refreshCadence: 'daily',
        resultsPerRefresh: 150,
        modes: ['local', 'relocation', 'dual'],
        corridors: 2,
        gates: 'full',
        trackedItems: null,
        evidenceTailoring: true,
        feasibilityPlanner: false,
        documentProvenance: true,
        historyRetentionDays: 365,
        exportDelete: true,
      },
    },
    {
      key: 'relocate',
      displayName: 'Relocate',
      features: {
        savedSearches: 10,
        refreshCadence: 'twice-daily',
        resultsPerRefresh: null,
        modes: ['local', 'relocation', 'dual'],
        corridors: null,
        gates: 'full',
        trackedItems: null,
        evidenceTailoring: true,
        feasibilityPlanner: true,
        documentProvenance: true,
        historyRetentionDays: 730,
        exportDelete: true,
      },
    },
  ];

  // Upsert each plan
  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { key: plan.key },
      update: { features: plan.features },
      create: {
        key: plan.key,
        displayName: plan.displayName,
        features: plan.features,
      },
    });
  }

  // Seed the nine prices
  const pricesToUpsert = [
    { planKey: 'focus', term: 'week', amountCents: 1200 },
    { planKey: 'focus', term: 'month', amountCents: 2900 },
    { planKey: 'focus', term: 'six_month', amountCents: 13900 },
    { planKey: 'focus', term: 'year', amountCents: 24900 },
    { planKey: 'relocate', term: 'week', amountCents: 2200 },
    { planKey: 'relocate', term: 'month', amountCents: 5900 },
    { planKey: 'relocate', term: 'six_month', amountCents: 27900 },
    { planKey: 'relocate', term: 'year', amountCents: 49900 },
    { planKey: 'relocate', term: 'one_time', amountCents: 7900 },
  ];

  for (const priceData of pricesToUpsert) {
    const plan = await prisma.plan.findUnique({
      where: { key: priceData.planKey },
    });

    if (!plan) {
      throw new Error(`Plan with key ${priceData.planKey} not found`);
    }

    // Find existing price by planId and term
    const existingPrice = await prisma.price.findFirst({
      where: {
        planId: plan.id,
        term: priceData.term,
      },
    });

    if (existingPrice) {
      // Update existing price
      await prisma.price.update({
        where: { id: existingPrice.id },
        data: { amountCents: priceData.amountCents },
      });
    } else {
      // Create new price
      await prisma.price.create({
        data: {
          planId: plan.id,
          term: priceData.term,
          amountCents: priceData.amountCents,
          currency: 'usd',
          stripePriceId: null,
        },
      });
    }
  }
}
