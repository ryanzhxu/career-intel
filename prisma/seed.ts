import { PrismaClient } from '@prisma/client';
import { seedPlans } from './seed-plans';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding plans and prices...');
  await seedPlans(prisma);
  console.log('Plans and prices seeded successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
