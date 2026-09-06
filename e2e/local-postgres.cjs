// An isolated PostgreSQL 16 for Windows development; Docker remains the CI default.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

async function main() {
  if (process.platform !== 'win32') throw new Error('Use Docker for PostgreSQL on this platform.');
  const binaries = await import('@embedded-postgres/windows-x64');
  const bin = path.dirname(binaries.pg_ctl);
  const root = path.resolve(__dirname, '..', '.local-postgres');
  const data = path.join(root, 'data');
  const run = (name, args, options = {}) => execFileSync(path.join(bin, name + '.exe'), args, { encoding: 'utf8', timeout: 60000, ...options });
  const running = () => { try { run('pg_ctl', ['-D', data, 'status']); return true; } catch { return false; } };
  if (process.argv[2] === 'stop') {
    if (fs.existsSync(data) && running()) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
    return;
  }
  fs.mkdirSync(root, { recursive: true });
  if (!fs.existsSync(path.join(data, 'PG_VERSION'))) {
    const passwordFile = path.join(root, '.init-password');
    fs.writeFileSync(passwordFile, 'postgres\n');
    try { run('initdb', ['-D', data, '-U', 'postgres', '--pwfile=' + passwordFile, '--auth=scram-sha-256', '--encoding=UTF8', '--locale=C']); }
    finally { fs.unlinkSync(passwordFile); }
  }
  if (!running()) run('pg_ctl', ['-D', data, '-l', path.join(root, 'postgres.log'), '-o', '-p 5433 -h 127.0.0.1', '-w', 'start'], { stdio: 'ignore' });
  const { PrismaClient } = require('../server/node_modules/@prisma/client');
  const db = new PrismaClient({ datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5433/postgres' });
  try {
    const databases = await db.$queryRaw`SELECT datname FROM pg_database WHERE datname='constru_manager_test'`;
    if (!databases.length) await db.$executeRawUnsafe('CREATE DATABASE constru_manager_test');
  } finally { await db.$disconnect(); }
  console.log('Local test PostgreSQL ready at 127.0.0.1:5433/constru_manager_test');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
