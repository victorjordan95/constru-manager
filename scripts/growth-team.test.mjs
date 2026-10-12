import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve('skills/growth-team');

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

test('global growth team starts with its coordinator contracts', () => {
  for (const relativePath of [
    'SKILL.md',
    'references/project-profile.md',
    'references/output-contract.md',
    'schemas/project-profile.schema.json',
    'templates/project-profile.yaml',
    'templates/brief.md',
    'templates/approval-record.md',
  ]) {
    assert.equal(existsSync(resolve(root, relativePath)), true, relativePath);
  }
});

test('every core specialist has a complete contract', () => {
  const names = [
    'strategy-positioning', 'market-intelligence', 'content-studio',
    'social-distribution', 'seo-aeo', 'sales-sdr', 'sales-qualification',
    'sales-proposals', 'lifecycle-success', 'retention-expansion',
    'growth-analytics',
  ];
  for (const name of names) {
    const content = readFileSync(resolve(root, `references/agents/${name}.md`), 'utf8');
    for (const heading of ['## Role', '## Inputs', '## Outputs', '## Guardrails', '## Never do']) {
      assert.match(content, new RegExp(heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    }
  }
});

test('coordinator routes by objective and exposes approval states', () => {
  const coordinator = readFileSync(resolve(root, 'SKILL.md'), 'utf8');
  assert.match(coordinator, /strategy-positioning/);
  assert.match(coordinator, /content-studio/);
  assert.match(coordinator, /sales-sdr/);
  assert.match(coordinator, /sales-qualification/);
  assert.match(coordinator, /sales-proposals/);
  assert.match(coordinator, /pending_approval/);
});

test('digital presence bootstrap covers a project with no channels', () => {
  const content = readFileSync(resolve(root, 'references/agents/digital-presence-bootstrap.md'), 'utf8');
  for (const phrase of ['domain', 'professional email', 'Instagram', 'DNS', 'landing page', 'analytics']) {
    assert.match(content, new RegExp(phrase, 'i'));
  }
  assert.match(content, /pending_approval/);
  assert.match(content, /Never create accounts|Never.*accounts/i);
});

test('Cantrus example is brand-specific but secret-free', () => {
  const profile = readFileSync(resolve(root, 'examples/cantrus-project-profile.yaml'), 'utf8');
  assert.match(profile, /brand:\s*Cantrus/);
  assert.match(profile, /previous_brands:/);
  assert.match(profile, /Constru Manager/);
  assert.doesNotMatch(profile, /(password|token|secret|api[_-]?key)\s*:/i);
});

test('brand migration requires a target domain before execution', () => {
  const migration = readFileSync(resolve(root, 'references/agents/brand-migration.md'), 'utf8');
  assert.match(migration, /domain.*approved|approved.*domain/i);
  assert.match(migration, /redirect/i);
  assert.match(migration, /pending_approval/);
  assert.match(migration, /OAuth|CORS|email/i);
});

test('package contains no credential-shaped literals', () => {
  const forbidden = /(sk-[A-Za-z0-9]{20,}|-----BEGIN .* PRIVATE KEY-----|password\s*:\s*[^"'\n]+|api[_-]?key\s*:\s*[^"'\n]+)/i;
  for (const file of walk(root)) assert.doesNotMatch(readFileSync(file, 'utf8'), forbidden, file);
});

test('installer supports an explicit destination and dry run', () => {
  const script = readFileSync(resolve('scripts/install-growth-team.ps1'), 'utf8');
  assert.match(script, /Destination/);
  assert.match(script, /WhatIf/);
  assert.match(script, /growth-team/);
});
