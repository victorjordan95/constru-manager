import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const emails = [
  'admin@conduta.dev',
  'davi@construcao.com',
  'super@constru.dev',
];

const users = await prisma.user.findMany({
  where: { email: { in: emails } },
  select: { email: true, organizationId: true },
});

console.log('Users found:', users);

const orgIds = users.map(u => u.organizationId).filter(Boolean);

if (orgIds.length === 0) {
  console.log('No organizations found.');
  process.exit(0);
}

const result = await prisma.organization.updateMany({
  where: { id: { in: orgIds } },
  data: { subscriptionStatus: 'active' },
});

console.log(`Updated ${result.count} organization(s) to active.`);
await prisma.$disconnect();
