import { execSync, spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import net from 'net';

const rootDir = path.resolve(__dirname, '..');
const serverDir = path.join(rootDir, 'server');

const testEnv = {
  ...process.env,
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5433/constru_manager_test',
  PORT: '3001',
  JWT_ACCESS_SECRET: 'e2e-test-access-secret-padding-padding-padding',
  JWT_REFRESH_SECRET: 'e2e-test-refresh-secret-padding-padding-padding',
  JWT_ACCESS_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
  CORS_ORIGIN: 'http://localhost:5173',
  TRUST_PROXY_HOPS: '1',
  NODE_ENV: 'test',
  CLOUDINARY_CLOUD_NAME: 'e2e-test-cloud',
  CLOUDINARY_API_KEY: 'e2e-test-api-key',
  CLOUDINARY_API_SECRET: 'e2e-test-api-secret',
  IMAGEKIT_PUBLIC_KEY: 'public_e2e-test-key',
  IMAGEKIT_PRIVATE_KEY: 'private_e2e-test-key',
  IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/e2e-test-account',
  STRIPE_SECRET_KEY: 'sk_test_e2e_fake_key',
  STRIPE_PRICE_ID: 'price_test_e2e_fake',
  STRIPE_WEBHOOK_SECRET: 'whsec_test_e2e_secret_padding_padding_padding',
  FRONTEND_URL: 'http://localhost:5173',
  GMAIL_USER: 'e2e@example.com',
  GMAIL_APP_PASSWORD: 'e2e-test-password',
};

function assertDockerAvailable(): void {
  try {
    execSync('docker info', { stdio: 'ignore', timeout: 15000 });
  } catch {
    throw new Error(
      '[e2e] Docker Desktop is not available. Start Docker Desktop and rerun: npm run e2e',
    );
  }
}

async function waitForPort(port: number, maxMs = 30_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    await new Promise<void>((resolve, reject) => {
      const sock = net.connect(port, '127.0.0.1', resolve);
      sock.on('error', reject);
      sock.unref();
    }).catch(async () => {
      await new Promise((r) => setTimeout(r, 500));
    });
    // Check again
    const open = await new Promise<boolean>((resolve) => {
      const sock = net.connect(port, '127.0.0.1', () => { sock.destroy(); resolve(true); });
      sock.on('error', () => resolve(false));
      sock.unref();
    });
    if (open) return;
  }
  throw new Error(`Port ${port} not available after ${maxMs}ms`);
}

async function waitForServer(url: string, maxMs = 30_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Server at ${url} not ready after ${maxMs}ms`);
}

export default async function globalSetup() {
  if (process.env.E2E_LOCAL_POSTGRES !== '1') assertDockerAvailable();

  // 1. Start Postgres container
  console.log('[e2e] Starting test Postgres...');
  execSync(process.env.E2E_LOCAL_POSTGRES === '1' ? 'node e2e/local-postgres.cjs start' : 'docker compose -f e2e/docker-compose.test.yml up -d --wait', {
    cwd: rootDir,
    stdio: 'inherit',
  });

  // 2. Wait for Postgres on port 5433
  await waitForPort(5433);
  console.log('[e2e] Postgres ready.');

  // 3. Run migrations against test DB
  console.log('[e2e] Running migrations...');
  if (process.env.E2E_LOCAL_POSTGRES === '1') {
    // This database is created by e2e/local-postgres.cjs exclusively for local
    // E2E runs. Resetting it makes reruns deterministic and cannot touch a
    // configured production URL.
    execSync('npx prisma migrate reset --force --skip-seed', {
      cwd: serverDir,
      env: testEnv,
      stdio: 'inherit',
    });
  }
  execSync('npx prisma migrate deploy', {
    cwd: serverDir,
    env: testEnv,
    stdio: 'inherit',
  });

  // 4. Seed base users (ADMIN + SALES) via existing seed script
  console.log('[e2e] Seeding base users...');
  execSync('npx prisma db seed', {
    cwd: serverDir,
    env: testEnv,
    stdio: 'inherit',
  });

  // 5. Start Express server on port 3001
  console.log('[e2e] Starting test server...');
  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const serverProcess: ChildProcess = spawn(
    npxCmd,
    ['ts-node', '-r', 'dotenv/config', 'src/server.ts'],
    {
      cwd: serverDir,
      env: testEnv,
      stdio: 'pipe',
      detached: false,
      shell: process.platform === 'win32',
    },
  );

  fs.writeFileSync(path.join(__dirname, '.server-pid'), String(serverProcess.pid!));

  serverProcess.stderr?.on('data', (d: Buffer) => {
    if (process.env.E2E_DEBUG) process.stderr.write('[server stderr] ' + d.toString());
  });
  serverProcess.stdout?.on('data', (d: Buffer) => {
    if (process.env.E2E_DEBUG) process.stdout.write('[server stdout] ' + d.toString());
  });
  serverProcess.on('exit', (code, signal) => {
    if (process.env.E2E_DEBUG) console.log(`[server] exited code=${code} signal=${signal}`);
  });

  // 6. Wait for server to accept connections
  // ts-node may need more than the default 30s on a cold workspace after
  // Prisma Client generation; keep startup failures distinct from test failures.
  await waitForServer('http://localhost:3001/auth/login', 60_000);
  console.log('[e2e] Test server ready on :3001');

  // 7. Create FINANCE user via API (seed only creates ADMIN + SALES)
  const loginRes = await fetch('http://localhost:3001/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@constru.dev', password: 'admin123' }),
  });
  if (!loginRes.ok) throw new Error(`[e2e] Admin login failed: ${loginRes.status}`);
  const loginData = (await loginRes.json()) as { accessToken: string };
  if (!loginData.accessToken) throw new Error('[e2e] Admin login returned no accessToken');
  const { accessToken } = loginData;

  const registerRes = await fetch('http://localhost:3001/auth/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      email: 'financeiro@constru.dev',
      password: 'finance123',
      role: 'FINANCE',
    }),
  });
  if (!registerRes.ok) {
    // The seed already creates financeiro@constru.dev; only a different failure matters.
    const body = await registerRes.text();
    if (!body.includes('EMAIL_TAKEN')) {
      throw new Error(`[e2e] FINANCE user registration failed: ${registerRes.status} ${body}`);
    }
  }

  console.log('[e2e] Setup complete.');
}
