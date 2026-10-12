# Time Comercial Global Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar um pacote global de skills/agentes com coordenador comercial, especialistas de crescimento e bootstrap de presença digital, reutilizável em qualquer projeto.

**Architecture:** O pacote terá uma fonte versionada em `skills/growth-team/` e uma instalação copiável para o diretório global de skills do Codex. Um `SKILL.md` coordenador roteará o contexto do projeto para referências especialistas e produzirá saídas padronizadas; perfis e artefatos específicos permanecerão em `growth/` no projeto consumidor.

**Tech Stack:** Markdown, YAML, JSON Schema, Node.js built-in test runner, PowerShell para instalação local; sem novas integrações externas ou dependências de runtime.

**Spec:** `docs/superpowers/specs/2026-10-12-time-comercial-global-design.md`

## Global Constraints

- O coordenador deverá operar sem conhecimento específico do Constru Manager.
- O time deverá aceitar um perfil opcional em `growth/project-profile.yaml`.
- Instruções globais ficam no pacote de skills; artefatos específicos ficam em `growth/`.
- Publicação, envio de mensagens, criação de contas, compra de domínio, alteração de DNS e mudanças públicas exigem aprovação humana.
- Nunca armazenar tokens, senhas ou segredos nos arquivos do projeto.
- Nunca afirmar que uma ação externa foi concluída sem evidência.
- O primeiro adaptador usará Cantrus e a identidade “Tinta e Tijolo”, sem contaminar as regras globais.
- A alteração da URL do Cantrus fica fora da execução inicial até existir um domínio-alvo aprovado.

## Review Focus

- Perfil ausente ou incompleto: o coordenador deve declarar hipóteses e fazer perguntas mínimas, não inventar dados — coberto no Task 2.
- Projeto sem e-mail, domínio ou rede social: o bootstrap deve entregar um plano completo de criação, não marcar canais como existentes — coberto no Task 4.
- Ação externa sem autorização: a saída deve ser “pendente de aprovação”, nunca “executada” — coberto nos Tasks 2 e 4.
- Segredo ou credencial no contexto/artefato: o pacote deve bloquear ou sinalizar o conteúdo — coberto no Task 5.
- Migração Constru Manager → Cantrus sem domínio final: deve gerar mapa e checklist, mas não redirect nem mudança efetiva — coberto no Task 4.

---

## File Map

- `skills/growth-team/SKILL.md` — contrato e comportamento do coordenador global.
- `skills/growth-team/references/agents/*.md` — papéis especialistas independentes.
- `skills/growth-team/references/project-profile.md` — contrato humano do perfil de projeto.
- `skills/growth-team/references/output-contract.md` — formato comum de resposta e estados de execução.
- `skills/growth-team/schemas/project-profile.schema.json` — campos estruturados do perfil.
- `skills/growth-team/templates/project-profile.yaml` — template copiável para qualquer projeto.
- `skills/growth-team/templates/brief.md` — brief comercial inicial.
- `skills/growth-team/templates/approval-record.md` — registro de aprovação para ações externas.
- `skills/growth-team/examples/cantrus-project-profile.yaml` — primeiro adaptador, sem segredos.
- `skills/growth-team/INSTALL.md` — instalação e atualização global.
- `scripts/install-growth-team.ps1` — cópia segura do pacote para o diretório global escolhido.
- `scripts/growth-team.test.mjs` — testes estruturais e de guardrails.

### Task 1: Criar o esqueleto versionado do pacote

**Files:**
- Create: `skills/growth-team/SKILL.md`
- Create: `skills/growth-team/references/project-profile.md`
- Create: `skills/growth-team/references/output-contract.md`
- Create: `skills/growth-team/schemas/project-profile.schema.json`
- Create: `skills/growth-team/templates/project-profile.yaml`
- Create: `skills/growth-team/templates/brief.md`
- Create: `skills/growth-team/templates/approval-record.md`
- Test: `scripts/growth-team.test.mjs`

**Interfaces:**
- Consumes: `docs/superpowers/specs/2026-10-12-time-comercial-global-design.md`.
- Produces: pacote com os diretórios e contratos que os especialistas dos Tasks 2–4 importarão conceitualmente.

- [ ] **Step 1: Write the failing structural test**

```js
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
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `node --test scripts/growth-team.test.mjs`

Expected: FAIL because the package files do not exist yet.

- [ ] **Step 3: Write the package contracts**

Create `SKILL.md` with these exact sections: `# Global Growth Team`, `## When to use`, `## Required input`, `## Routing`, `## Output states`, `## Approval gate`, and `## Never do`. It must route by objective, not by brand, and point to the specialist references by relative path.

Define the profile keys in `project-profile.md`: `brand`, `previous_brands`, `product`, `category`, `audience`, `regions`, `value_proposition`, `pricing`, `current_domain`, `desired_domain`, `channels`, `goals`, `constraints`, and `permissions`.

Define the output contract with the required fields: `objective`, `audience`, `assumptions`, `recommended_specialists`, `deliverables`, `metrics`, `risks`, `approval_required`, and `next_action`.

Create the JSON Schema with those profile keys, allowing `previous_brands`, `regions`, and `channels` to be arrays and requiring `brand`, `product`, `audience`, `value_proposition`, `goals`, and `permissions`.

Create the YAML template with safe example values such as `brand: "Nome da marca"` and empty channel lists. Do not include passwords, tokens, API keys, or real credentials.

Create `brief.md` and `approval-record.md` as copyable forms whose action status is one of `draft`, `pending_approval`, `approved`, `executed`, or `rejected`.

- [ ] **Step 4: Run the structural test and verify it passes**

Run: `node --test scripts/growth-team.test.mjs`

Expected: PASS for the package contracts.

- [ ] **Step 5: Commit the package contracts**

```bash
git add skills/growth-team scripts/growth-team.test.mjs
git commit -m "feat: add global growth team contracts"
```

### Task 2: Implement the coordinator and specialist routing references

**Files:**
- Modify: `skills/growth-team/SKILL.md`
- Create: `skills/growth-team/references/agents/strategy-positioning.md`
- Create: `skills/growth-team/references/agents/market-intelligence.md`
- Create: `skills/growth-team/references/agents/content-studio.md`
- Create: `skills/growth-team/references/agents/social-distribution.md`
- Create: `skills/growth-team/references/agents/seo-aeo.md`
- Create: `skills/growth-team/references/agents/sales-sdr.md`
- Create: `skills/growth-team/references/agents/sales-qualification.md`
- Create: `skills/growth-team/references/agents/sales-proposals.md`
- Create: `skills/growth-team/references/agents/lifecycle-success.md`
- Create: `skills/growth-team/references/agents/retention-expansion.md`
- Create: `skills/growth-team/references/agents/growth-analytics.md`
- Modify: `scripts/growth-team.test.mjs`

**Interfaces:**
- Consumes: profile and output contracts from Task 1.
- Produces: specialist references, each exposing `Role`, `Inputs`, `Outputs`, `Guardrails`, and `Never do` sections; the coordinator maps objective keywords to these files.

- [ ] **Step 1: Add a failing test for specialist completeness and routing**

Extend the test imports with `readFileSync` from `node:fs` before adding these tests:

```js
import { readFileSync } from 'node:fs';

test('every core specialist has a complete contract', () => {
  const names = [
    'strategy-positioning', 'market-intelligence', 'content-studio',
    'social-distribution', 'seo-aeo', 'sales-sdr', 'sales-qualification',
    'sales-proposals', 'lifecycle-success',
    'retention-expansion', 'growth-analytics',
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
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `node --test scripts/growth-team.test.mjs`

Expected: FAIL because specialist files and routing entries are missing.

- [ ] **Step 3: Create the specialist references**

Each file must state exactly one purpose, required inputs, concrete deliverables, metrics it may suggest, and limits. The coordinator must choose strategy before content when positioning is absent, choose qualification before a sales proposal when no ICP exists, route onboarding to lifecycle-success, route churn and upgrade work to retention-expansion, and choose analytics after every campaign or sales experiment.

The specialist instructions must produce drafts and recommendations by default. Any social post, email campaign, outbound message, discount, or public claim must have `approval_required: true` until the user approves it.

- [ ] **Step 4: Update coordinator routing**

Add an explicit routing table to `SKILL.md`: brand/ICP/value proposition → strategy; competitors/prices/market → market intelligence; post/article/video/email → content; Instagram/LinkedIn/calendar → social; search/AI visibility → SEO/AEO; lead/prospect/list → SDR; lead score/CRM/fit → sales-qualification; demo/objection/proposal/follow-up → sales-proposals; onboarding/activation → lifecycle-success; churn/upgrade/expansion → retention-expansion; CAC/conversion/ROI → analytics.

Require every coordinator response to use the output contract and to state whether the result is `draft`, `pending_approval`, `approved`, `executed`, or `rejected`.

- [ ] **Step 5: Run the tests and verify they pass**

Run: `node --test scripts/growth-team.test.mjs`

Expected: PASS for all specialist completeness and routing tests.

- [ ] **Step 6: Commit the coordinator and core specialists**

```bash
git add skills/growth-team scripts/growth-team.test.mjs
git commit -m "feat: add growth team coordinator and specialists"
```

### Task 3: Add the digital-presence bootstrap specialist

**Files:**
- Create: `skills/growth-team/references/agents/digital-presence-bootstrap.md`
- Modify: `skills/growth-team/SKILL.md`
- Modify: `scripts/growth-team.test.mjs`

**Interfaces:**
- Consumes: profile, output, approval, and specialist contracts from Tasks 1–2.
- Produces: a specialist that turns a project with missing channels into a domain, email, social, landing-page, analytics, and first-content setup plan.

- [ ] **Step 1: Add a failing bootstrap behavior test**

```js
test('digital presence bootstrap covers a project with no channels', () => {
  const content = readFileSync(resolve(root, 'references/agents/digital-presence-bootstrap.md'), 'utf8');
  for (const phrase of ['domain', 'professional email', 'Instagram', 'DNS', 'landing page', 'analytics']) {
    assert.match(content, new RegExp(phrase, 'i'));
  }
  assert.match(content, /pending_approval/);
  assert.match(content, /Never create accounts|Never.*accounts/i);
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `node --test scripts/growth-team.test.mjs`

Expected: FAIL because the bootstrap reference is missing.

- [ ] **Step 3: Write the bootstrap specialist**

Define a fixed output sequence: brand baseline, domain options, URL map, email identities, DNS checklist, social account plan, profile copy, initial visual asset list, first 30-day editorial calendar, analytics checklist, and approval queue.

When `channels` is empty, the agent must say that the project has no confirmed channels. It may draft names, bios, DNS records, launch copy, and checklists, but must not claim account creation or publication.

- [ ] **Step 4: Wire bootstrap routing into the coordinator**

Route `no channels`, `new brand`, `new domain`, `create Instagram`, `create email`, and `bootstrap presence` to `digital-presence-bootstrap` before social-distribution. Keep it separate from content production so channel setup is not confused with posting.

- [ ] **Step 5: Run the tests and verify they pass**

Run: `node --test scripts/growth-team.test.mjs`

Expected: PASS for missing-channel behavior and coordinator routing.

- [ ] **Step 6: Commit the bootstrap specialist**

```bash
git add skills/growth-team scripts/growth-team.test.mjs
git commit -m "feat: add digital presence bootstrap specialist"
```

### Task 4: Add the Cantrus adapter and rebrand migration workflow

**Files:**
- Create: `skills/growth-team/references/agents/brand-migration.md`
- Create: `skills/growth-team/examples/cantrus-project-profile.yaml`
- Modify: `skills/growth-team/SKILL.md`
- Modify: `scripts/growth-team.test.mjs`

**Interfaces:**
- Consumes: generic contracts from Tasks 1–3 and the existing identity source `[[Cantrus Identidade Visual 2026-10-12]]`.
- Produces: a generic brand-migration specialist plus a safe Cantrus example profile; no live domain or credential changes.

- [ ] **Step 1: Add failing migration safety tests**

```js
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
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `node --test scripts/growth-team.test.mjs`

Expected: FAIL because the migration reference and Cantrus profile are missing.

- [ ] **Step 3: Write the generic brand-migration specialist**

Require inventory of old names, URLs, metadata, auth callbacks, API CORS, email identities, public links, social handles, and documentation. The specialist must output an old-to-new map, redirect plan, dependency checklist, verification plan, communication copy, and approval queue.

If `desired_domain` is empty or not approved, the output status must remain `pending_approval` and execution steps must be disabled. The specialist must never edit application URLs by inference.

- [ ] **Step 4: Create the Cantrus profile**

Use `brand: Cantrus`, `previous_brands: [Constru Manager]`, the product category and value proposition from the project context, `current_domain` only if confirmed, and an empty `desired_domain` until the user supplies it. Reference the “Tinta e Tijolo” identity without copying secrets or inventing a domain.

- [ ] **Step 5: Wire migration routing into the coordinator**

Route `rebrand`, `rename`, `old brand`, `new URL`, `redirect`, `domain migration`, and `Constru Manager → Cantrus` to `brand-migration`. Require the output contract and the target-domain approval gate.

- [ ] **Step 6: Run the tests and verify they pass**

Run: `node --test scripts/growth-team.test.mjs`

Expected: PASS for secret-free Cantrus profile and migration safety.

- [ ] **Step 7: Commit the Cantrus adapter**

```bash
git add skills/growth-team scripts/growth-team.test.mjs
git commit -m "feat: add brand migration and Cantrus adapter"
```

### Task 5: Add installation, secret scanning, and operator documentation

**Files:**
- Create: `skills/growth-team/INSTALL.md`
- Create: `scripts/install-growth-team.ps1`
- Modify: `scripts/growth-team.test.mjs`
- Modify: `skills/growth-team/SKILL.md`

**Interfaces:**
- Consumes: completed package from Tasks 1–4.
- Produces: repeatable installation into a user-selected global skills directory and documentation for direct specialist use.

- [ ] **Step 1: Add failing installer and secret-safety tests**

Extend the test imports with `readdirSync` and `readFileSync` from `node:fs`, and define this helper once near the top of the test file:

```js
function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

test('package contains no credential-shaped literals', () => {
  const files = walk(resolve('skills/growth-team'));
  const forbidden = /(sk-[A-Za-z0-9]{20,}|-----BEGIN .* PRIVATE KEY-----|password\s*:\s*[^"'\n]+|api[_-]?key\s*:\s*[^"'\n]+)/i;
  for (const file of files) assert.doesNotMatch(readFileSync(file, 'utf8'), forbidden, file);
});

test('installer supports an explicit destination and dry run', () => {
  const script = readFileSync(resolve('scripts/install-growth-team.ps1'), 'utf8');
  assert.match(script, /Destination/);
  assert.match(script, /WhatIf/);
  assert.match(script, /growth-team/);
});
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `node --test scripts/growth-team.test.mjs`

Expected: FAIL because installer and documentation are missing.

- [ ] **Step 3: Implement the installer**

Create `install-growth-team.ps1` with a mandatory `-Destination` parameter and a `-WhatIf` switch. Resolve the source directory from the script location, copy only `skills/growth-team/`, refuse a destination that is a file, create the destination directory when absent, and print the final installed path. Do not read or copy environment secrets.

Example invocation:

```powershell
.\scripts\install-growth-team.ps1 -Destination "C:\Users\<user>\.codex\skills" -WhatIf
```

- [ ] **Step 4: Write operator documentation**

Document installation, updating, direct specialist invocation, coordinator invocation, project profile creation, artifact location, approval states, and the Cantrus example. Include the limitation that external account creation and DNS changes require human credentials and approval.

- [ ] **Step 5: Add a package-level secret guardrail to `SKILL.md`**

Add explicit instructions to refuse secret persistence and to redact credential-like values from outputs. State that a failed external action must be reported as failed or pending, never successful.

- [ ] **Step 6: Run the full structural test suite**

Run: `node --test scripts/growth-team.test.mjs`

Expected: PASS for contracts, routing, bootstrap, Cantrus migration, installer, and secret safety.

- [ ] **Step 7: Test installer dry run**

Run: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-growth-team.ps1 -Destination (Join-Path $PWD 'test-install-root') -WhatIf`

Expected: command prints the planned destination and does not create or modify `test-install-root`.

- [ ] **Step 8: Commit installation and documentation**

```bash
git add skills/growth-team scripts/install-growth-team.ps1 scripts/growth-team.test.mjs
git commit -m "feat: add global growth team installer"
```

### Task 6: Final verification and handoff

**Files:**
- Modify: `skills/growth-team/SKILL.md` only if verification finds a contract mismatch.
- Modify: `skills/growth-team/INSTALL.md` only if verification finds an operator gap.

**Interfaces:**
- Consumes: all package files and commits from Tasks 1–5.
- Produces: verified package ready for global installation; no Cantrus URL change is performed.

- [ ] **Step 1: Run the complete test suite**

Run: `node --test scripts/growth-team.test.mjs`

Expected: all tests PASS.

- [ ] **Step 2: Validate the package file map**

Run: `Get-ChildItem -Recurse skills/growth-team | Select-Object FullName`

Expected: coordinator, nine core specialists, bootstrap specialist, migration specialist, contracts, schemas, templates, example, and installation guide are present.

- [ ] **Step 3: Exercise the generic flow manually**

Use a temporary profile with `channels: []`, no `desired_domain`, and a fictional product. Confirm the coordinator returns a bootstrap plan, marks account/domain actions as `pending_approval`, and does not mention Cantrus-specific assumptions.

- [ ] **Step 4: Exercise the Cantrus flow manually**

Use `skills/growth-team/examples/cantrus-project-profile.yaml`. Confirm the coordinator routes rebrand work to migration, references the old name, keeps the new domain unresolved, and outputs a verification plan instead of changing URLs.

- [ ] **Step 5: Commit any verification-only corrections**

```bash
git add skills/growth-team scripts/growth-team.test.mjs
git commit -m "test: verify global growth team package"
```

- [ ] **Step 6: Install only after user approval**

Run the installer with the user-approved global destination, first with `-WhatIf`, then without it. Record the installed path and version/commit in the handoff. Do not create external accounts or modify DNS as part of this package installation.
