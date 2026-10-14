// Creates a dedicated local database; never changes the development/production DB.
const { PrismaClient } = require('../server/node_modules/@prisma/client')
async function main() {
  const db = new PrismaClient({ datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5433/postgres' })
  try {
    const rows = await db.$queryRaw`SELECT datname FROM pg_database WHERE datname='constru_whatsapp_test'`
    if (!rows.length) await db.$executeRawUnsafe('CREATE DATABASE constru_whatsapp_test')
    if (process.argv.includes('--dash')) {
      const dash = await db.$queryRaw`SELECT datname FROM pg_database WHERE datname='whatsapp_dash_test'`
      if (!dash.length) await db.$executeRawUnsafe('CREATE DATABASE whatsapp_dash_test')
    }
    console.log('Dedicated WhatsApp test database ready')
  } finally { await db.$disconnect() }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
