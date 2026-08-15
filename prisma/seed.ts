import { PrismaClient } from '@prisma/client';
import { seedPlans } from './seed-plans';
import { seedStripePrices } from './seed-stripe-prices';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding plans and prices...');
  await seedPlans(prisma);
  console.log('Plans and prices seeded successfully.');

  console.log('Seeding Stripe prices...');
  await seedStripePrices(prisma);
  console.log('Stripe prices seeded successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
