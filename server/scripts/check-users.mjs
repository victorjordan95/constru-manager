import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const users = await prisma.user.findMany({
  where: { email: { in: ['admin@conduta.dev', 'davi@construcao.com', 'super@constru.dev'] } },
  select: { email: true, role: true, organizationId: true },
});
console.log(JSON.stringify(users, null, 2));
await prisma.$disconnect();
