import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve('skills/growth-team');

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
