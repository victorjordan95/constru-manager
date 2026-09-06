const { spawnSync } = require('node:child_process');
const path = require('node:path');
const result = spawnSync(process.execPath, [require.resolve('@playwright/test/cli'), 'test', '--config', 'e2e/playwright.config.ts', ...process.argv.slice(2)], {
  cwd: path.resolve(__dirname, '..'), env: { ...process.env, E2E_LOCAL_POSTGRES: '1' }, stdio: 'inherit',
});
process.exitCode = result.status ?? 1;
