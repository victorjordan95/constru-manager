import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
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
