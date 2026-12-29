// Só leitura: lista índices INVÁLIDOS nas tabelas do projeto (schema da conexão).
// Um CREATE INDEX CONCURRENTLY interrompido (timeout, queda, deploy cancelado)
// deixa o índice INVALID: ele existe, mas o Postgres não usa, e o IF NOT EXISTS
// da migração pula a recriação. Ver docs/migracao-indices.md.
//
// Uso:  npm run db:check-indexes        (sai com código 1 se houver índice inválido)
// Produção, depois do deploy: railway run npm run db:check-indexes
require('dotenv').config()
const { PrismaClient } = require('@prisma/client')

const INVALID_INDEXES_SQL = `
  SELECT i.relname AS "index", t.relname AS "table"
  FROM pg_index x
  JOIN pg_class i ON i.oid = x.indexrelid
  JOIN pg_class t ON t.oid = x.indrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE NOT x.indisvalid AND n.nspname = current_schema()
  ORDER BY 1`

async function findInvalidIndexes(prisma) {
  return prisma.$queryRawUnsafe(INVALID_INDEXES_SQL)
}

async function main() {
  const prisma = new PrismaClient()
  try {
    const invalid = await findInvalidIndexes(prisma)
    if (invalid.length === 0) {
      console.log('OK: nenhum índice inválido.')
      return 0
    }
    console.error(`ERRO: ${invalid.length} índice(s) inválido(s):`)
    for (const row of invalid) console.error(`  - "${row.index}" (tabela "${row.table}")`)
    console.error('Siga docs/migracao-indices.md para recriar.')
    return 1
  } catch (err) {
    // Nunca a mensagem do erro: pode conter a URL do banco com a senha.
    const code = typeof err?.code === 'string' && /^[A-Z0-9_]{1,32}$/.test(err.code) ? err.code : 'sem código'
    console.error(`ERRO: não foi possível consultar o banco (${code}).`)
    return 2
  } finally {
    await prisma.$disconnect()
  }
}

module.exports = { findInvalidIndexes, INVALID_INDEXES_SQL }

if (require.main === module) {
  main().then((code) => { process.exitCode = code })
}
