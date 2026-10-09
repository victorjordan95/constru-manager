import { defineConfig } from '@playwright/test';

// Runs the journeys against a deployed environment with a dedicated test
// account. Creates identifiable E2E data; never point it at a real customer.
//   E2E_BASE_URL=https://... E2E_API_URL=https://... E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... \
//   npx playwright test --config e2e/playwright.prod.config.ts
for (const name of ['E2E_BASE_URL', 'E2E_API_URL', 'E2E_ADMIN_EMAIL', 'E2E_ADMIN_PASSWORD']) {
  if (!process.env[name]) throw new Error(`${name} is required for the remote E2E run`);
}

export default defineConfig({
  testDir: '.',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // FINANCE/SALES restriction checks need separate role accounts; the rate
  // limit check spoofs X-Forwarded-For, which a real proxy rightly ignores.
  grepInvert: /financeiro consulta|permite consulta ao FINANCE|rate limits separados por IP/,
  use: {
    baseURL: process.env.E2E_BASE_URL,
    trace: 'retain-on-failure',
    timezoneId: 'America/Sao_Paulo',
    locale: 'pt-BR',
  },
  projects: [
    { name: 'setup', testMatch: '**/auth.setup.ts' },
    { name: 'e2e', testMatch: '**/specs/*.spec.ts', dependencies: ['setup'] },
  ],
});
