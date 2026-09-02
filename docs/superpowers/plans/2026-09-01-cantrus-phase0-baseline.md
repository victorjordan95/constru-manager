# Cantrus Fase 0 + PR 1 Baseline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** tornar o setup e a verificação do Cantrus reproduzíveis em ambiente local e CI, com evidência clara dos bloqueios e sem ampliar o domínio funcional.

**Architecture:** manter cliente, servidor e E2E como três superfícies de verificação independentes. O cliente executa lint/test/build; o servidor executa migrations, build e Jest contra PostgreSQL dedicado; o E2E inicia seu próprio banco Docker e publica artefatos de diagnóstico. Nenhuma migration ou novo módulo de produto entra neste ciclo.

**Tech Stack:** React 19, Vite 8, TypeScript 6, ESLint, Vitest, Express 5, Prisma 6, PostgreSQL 16, Jest 30, Supertest, Playwright e GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-09-01-cantrus-phase0-baseline-design.md`

## Global Constraints

- “Não haverá migration Prisma, novo modelo ou mudança de contrato de negócio neste ciclo.”
- “Nenhum teste poderá apontar implicitamente para um banco de desenvolvimento.”
- “Os testes de integração do servidor devem usar uma URL de banco explicitamente configurada para teste.”
- “A CI usará um serviço PostgreSQL efêmero na porta padrão do job.”
- “E2E ficará em job separado, com Docker e artefatos de diagnóstico.”
- Não usar credenciais reais de Stripe, Cloudinary, Resend ou Gmail em testes.
- Preservar as alterações existentes e não modificar `.claude/settings.local.json`, `.impeccable/`, `PRODUCT.md` ou `changelog.html`.

---

### Task 1: Documentar o contrato de ambiente e o caminho de setup

**Files:**
- Create: `README.md`
- Create: `server/.env.test.example`
- Modify: `server/.env.example`
- Modify: `client/.env.example`
- Modify: `docs/GUIA_DE_USO.md`

**Interfaces:**
- Consumes: `server/src/config/env.schema.ts`, `e2e/docker-compose.test.yml` e os scripts existentes de `server/package.json`, `client/package.json` e `package.json`.
- Produces: instruções únicas para instalação, seed, migrations, testes unitários/integração, lint, build e E2E; contrato de variáveis para runtime e teste.

- [ ] **Step 1: Registrar o setup que atualmente falta na documentação**

Adicionar ao `README.md` uma visão curta do monorepo, pré-requisitos (Node.js 22+, npm, PostgreSQL ou Docker Desktop), links para `docs/GUIA_DE_USO.md` e os comandos de verificação.

Atualizar `docs/GUIA_DE_USO.md` para documentar, nesta ordem:

```powershell
Push-Location server
npm ci
npx prisma generate
Copy-Item .env.test.example .env.test
$env:DATABASE_URL = 'postgresql://postgres:postgres@localhost:5433/constru_manager_test'
npx prisma migrate deploy
Remove-Item Env:DATABASE_URL
npm test -- --runInBand
Pop-Location
Push-Location client
npm ci
npm run lint
npm run test
npm run build
Pop-Location
docker compose -f e2e/docker-compose.test.yml up -d
npm run e2e
```

Documentar que o banco local de E2E usa `localhost:5433`, que os testes do servidor usam a `DATABASE_URL` definida no ambiente de teste e que o Docker Desktop precisa estar iniciado para `npm run e2e`.

- [ ] **Step 2: Escrever o arquivo de variáveis de teste sem segredos**

Criar `server/.env.test.example` com o contrato completo exigido pelo schema:

```dotenv
DATABASE_URL=postgresql://postgres:postgres@localhost:5433/constru_manager_test
JWT_ACCESS_SECRET=test-access-secret-padding-padding-padding
JWT_REFRESH_SECRET=test-refresh-secret-padding-padding-padding
JWT_ACCESS_EXPIRES_IN=4h
JWT_REFRESH_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:5173
NODE_ENV=test
CLOUDINARY_CLOUD_NAME=test-cloud
CLOUDINARY_API_KEY=test-api-key
CLOUDINARY_API_SECRET=test-api-secret
STRIPE_SECRET_KEY=sk_test_fake_key
STRIPE_PRICE_ID=price_test_fake
STRIPE_WEBHOOK_SECRET=whsec_test_secret_padding_padding_padding
FRONTEND_URL=http://localhost:5173
GMAIL_USER=test@example.com
GMAIL_APP_PASSWORD=test-app-password
```

Atualizar `server/.env.example` para manter todas as chaves aceitas por `envSchema`, incluindo `CLOUDINARY_*`, e atualizar `client/.env.example` com uma linha explicando que `VITE_API_BASE_URL` aponta para o servidor local.

- [ ] **Step 3: Verificar documentação e exemplos**

Executar:

```powershell
rg -n "DATABASE_URL|JWT_ACCESS_SECRET|CLOUDINARY|STRIPE|GMAIL|VITE_API_BASE_URL|5433|npm run e2e" README.md docs/GUIA_DE_USO.md server/.env.example server/.env.test.example client/.env.example
git diff --check
```

Esperado: todas as variáveis do schema aparecem em um exemplo, a porta `5433` aparece no fluxo de teste e `git diff --check` não encontra whitespace inválido.

- [ ] **Step 4: Commitar a documentação do ambiente**

```bash
git add README.md docs/GUIA_DE_USO.md server/.env.example server/.env.test.example client/.env.example
git commit -m "docs: document reproducible Cantrus setup"
```

---

### Task 2: Tornar Jest determinístico e o teardown de quotes resiliente

**Files:**
- Modify: `server/jest.setup.ts`
- Modify: `server/src/features/quotes/quotes.routes.test.ts`
- Test: `server/src/config/env.schema.test.ts`
- Test: `server/src/features/quotes/quotes.routes.test.ts`

**Interfaces:**
- Consumes: `.env.test` quando existir, variáveis já definidas pelo processo e `server/.env.example`.
- Produces: Jest com defaults seguros para todas as variáveis obrigatórias e teardown que não usa IDs indefinidos quando `beforeAll` falha.

- [ ] **Step 1: Escrever o caso de configuração mínima de teste**

Adicionar a `server/src/config/env.schema.test.ts` um caso que valide que os placeholders usados pelo setup satisfazem o schema:

```ts
it('accepts the complete non-secret test environment contract', () => {
  const result = envSchema.safeParse({
    DATABASE_URL: 'postgresql://postgres:postgres@localhost:5433/constru_manager_test',
    JWT_ACCESS_SECRET: 'test-access-secret-padding-padding-padding',
    JWT_REFRESH_SECRET: 'test-refresh-secret-padding-padding-padding',
      JWT_ACCESS_EXPIRES_IN: '4h',
    JWT_REFRESH_EXPIRES_IN: '7d',
    CORS_ORIGIN: 'http://localhost:5173',
    NODE_ENV: 'test',
    CLOUDINARY_CLOUD_NAME: 'test-cloud',
    CLOUDINARY_API_KEY: 'test-api-key',
    CLOUDINARY_API_SECRET: 'test-api-secret',
    STRIPE_SECRET_KEY: 'sk_test_fake_key',
    STRIPE_PRICE_ID: 'price_test_fake',
    STRIPE_WEBHOOK_SECRET: 'whsec_test_secret_padding_padding_padding',
    FRONTEND_URL: 'http://localhost:5173',
    GMAIL_USER: 'test@example.com',
    GMAIL_APP_PASSWORD: 'test-app-password',
  })

  expect(result.success).toBe(true)
})
```

- [ ] **Step 2: Rodar o teste de contrato para confirmar a baseline**

Run: `npm test -- --runInBand src/config/env.schema.test.ts` from `server/`

Expected: PASS. Se o teste falhar por estado global do `.env`, registrar a variável contaminante antes de alterar o setup.

- [ ] **Step 3: Implementar carregamento de ambiente de teste**

Atualizar `server/jest.setup.ts` para carregar `.env.test` antes de `.env`, sem sobrescrever variáveis já fornecidas pelo processo, e definir fallback para todas as variáveis obrigatórias:

```ts
import { config } from 'dotenv'

config({ path: '.env.test' })

process.env.DATABASE_URL ??= 'postgresql://postgres:postgres@localhost:5433/constru_manager_test'
process.env.JWT_ACCESS_SECRET ??= 'test-access-secret-padding-padding-padding'
process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret-padding-padding-padding'
process.env.JWT_ACCESS_EXPIRES_IN ??= '4h'
process.env.JWT_REFRESH_EXPIRES_IN ??= '7d'
process.env.CORS_ORIGIN ??= 'http://localhost:5173'
process.env.NODE_ENV ??= 'test'
process.env.CLOUDINARY_CLOUD_NAME ??= 'test-cloud'
process.env.CLOUDINARY_API_KEY ??= 'test-api-key'
process.env.CLOUDINARY_API_SECRET ??= 'test-api-secret'
process.env.STRIPE_SECRET_KEY ??= 'sk_test_fake_key'
process.env.STRIPE_PRICE_ID ??= 'price_test_fake'
process.env.STRIPE_WEBHOOK_SECRET ??= 'whsec_test_secret_padding_padding_padding'
process.env.FRONTEND_URL ??= 'http://localhost:5173'
process.env.GMAIL_USER ??= 'test@example.com'
process.env.GMAIL_APP_PASSWORD ??= 'test-app-password'

config({ path: '.env' })
```

Como o `dotenv` não sobrescreve variáveis já presentes no processo, os defaults e valores de `.env.test` mantêm o Jest fora do banco de desenvolvimento; `.env` só completa variáveis ausentes.

- [ ] **Step 4: Escrever o caso de teardown após setup incompleto**

No `quotes.routes.test.ts`, proteger o cleanup com um estado de setup concluído e remover IDs inválidos antes do `updateMany`:

```ts
let setupCompleted = false

beforeAll(async () => {
  // manter o setup existente
  setupCompleted = true
})

afterAll(async () => {
  const quoteIds = createdQuoteIds.filter((id): id is string => Boolean(id))

  if (setupCompleted && testOrgId && quoteIds.length > 0) {
    await prisma.quote.updateMany({
      where: { id: { in: quoteIds } },
      data: { activeVersionId: null },
    })
  }

  if (testOrgId) {
    await prisma.organization.delete({ where: { id: testOrgId } })
  }

  await prisma.$disconnect()
})
```

Preservar as deleções existentes de usuários, clientes, produtos, kits e quotes, mas condicioná-las a IDs realmente criados e manter `prisma.$disconnect()` sempre executado.

- [ ] **Step 5: Rodar testes sem banco para validar o contrato e a falha primária**

Run: `npm test -- --runInBand src/config/env.schema.test.ts src/features/auth/auth.service.test.ts` from `server/`

Expected: PASS mesmo sem PostgreSQL, porque esses testes não precisam consultar o banco.

Run: `npm test -- --runInBand src/features/quotes/quotes.routes.test.ts` from `server/`

Expected sem PostgreSQL: falha com a causa primária de conexão em `localhost:5433` e sem `Invalid value for argument in[0]` no teardown.

- [ ] **Step 6: Commitar o setup de testes**

```bash
git add server/jest.setup.ts server/src/config/env.schema.test.ts server/src/features/quotes/quotes.routes.test.ts
git commit -m "test: make server integration setup deterministic"
```

---

### Task 3: Adicionar CI para cliente e servidor

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: `client/package-lock.json`, `server/package-lock.json`, `server/src/prisma/schema.prisma` e os scripts npm existentes.
- Produces: jobs independentes `client` e `server`; o job do servidor fornece PostgreSQL efêmero e variáveis fake de integração.

- [ ] **Step 1: Escrever o workflow com jobs separados**

Criar `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  client:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: client
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: client/package-lock.json
      - run: npm ci
      - run: npm run lint
      - run: npm run test
      - run: npm run build

  server:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_DB: constru_manager_test
          POSTGRES_USER: postgres
          POSTGRES_PASSWORD: postgres
        ports:
          - 5432:5432
        options: >-
          --health-cmd "pg_isready -U postgres -d constru_manager_test"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
    defaults:
      run:
        working-directory: server
    env:
      DATABASE_URL: postgresql://postgres:postgres@localhost:5432/constru_manager_test
      JWT_ACCESS_SECRET: test-access-secret-padding-padding-padding
      JWT_REFRESH_SECRET: test-refresh-secret-padding-padding-padding
      JWT_ACCESS_EXPIRES_IN: 4h
      JWT_REFRESH_EXPIRES_IN: 7d
      CORS_ORIGIN: http://localhost:5173
      NODE_ENV: test
      CLOUDINARY_CLOUD_NAME: test-cloud
      CLOUDINARY_API_KEY: test-api-key
      CLOUDINARY_API_SECRET: test-api-secret
      STRIPE_SECRET_KEY: sk_test_fake_key
      STRIPE_PRICE_ID: price_test_fake
      STRIPE_WEBHOOK_SECRET: whsec_test_secret_padding_padding_padding
      FRONTEND_URL: http://localhost:5173
      GMAIL_USER: test@example.com
      GMAIL_APP_PASSWORD: test-app-password
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: server/package-lock.json
      - run: npm ci
      - run: npx prisma generate
      - run: npx prisma migrate deploy
      - run: npm run build
      - run: npm test -- --runInBand
```

- [ ] **Step 2: Validar sintaxe e caminhos do workflow**

Run: `rg -n "name: CI|client:|server:|npm ci|prisma migrate deploy|npm run lint|npm run test|npm run build" .github/workflows/ci.yml`

Expected: o workflow contém checkout, setup Node 22, cache dos dois lockfiles, PostgreSQL no job do servidor e todos os comandos exigidos.

- [ ] **Step 3: Executar localmente os mesmos comandos da CI**

Run from repository root:

```powershell
Push-Location client; npm ci; npm run lint; npm run test; npm run build; Pop-Location
Push-Location server; npm ci; npx prisma generate; npx prisma migrate deploy; npm run build; npm test -- --runInBand; Pop-Location
```

Expected: cliente passa completamente; servidor passa quando `DATABASE_URL` aponta para um PostgreSQL de teste migrado. Sem banco, a falha deve ser a conexão, não erro de importação ou segredo ausente.

- [ ] **Step 4: Commitar a pipeline**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: verify client and server independently"
```

---

### Task 4: Tornar o preflight E2E explícito e executável em CI

**Files:**
- Modify: `e2e/global-setup.ts`
- Modify: `.github/workflows/ci.yml`
- Test: `e2e/tsconfig.json` via `npx tsc -p e2e/tsconfig.json --noEmit`

**Interfaces:**
- Consumes: Docker Compose definido em `e2e/docker-compose.test.yml`, `e2e/playwright.config.ts` e `client/.env.e2e`.
- Produces: erro acionável quando o Docker daemon não está disponível; job E2E separado com upload de traces, screenshots e resultados quando falhar.

- [ ] **Step 1: Escrever o preflight que falha com causa acionável**

Adicionar antes do `docker compose up -d` em `e2e/global-setup.ts`:

```ts
function assertDockerAvailable(): void {
  try {
    execSync('docker info', { stdio: 'ignore' })
  } catch {
    throw new Error(
      '[e2e] Docker Desktop is not available. Start Docker Desktop and rerun: npm run e2e',
    )
  }
}
```

Chamar `assertDockerAvailable()` no início de `globalSetup()` e adicionar ao `testEnv` os placeholders exigidos pelo `envSchema`: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET`, `FRONTEND_URL`, `GMAIL_USER` e `GMAIL_APP_PASSWORD`.

- [ ] **Step 2: Adicionar job E2E à CI**

Adicionar ao workflow um job `e2e` separado:

```yaml
  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: |
            package-lock.json
            client/package-lock.json
            server/package-lock.json
      - run: npm ci
      - run: npm ci
        working-directory: client
      - run: npm ci
        working-directory: server
      - run: npx tsc -p e2e/tsconfig.json --noEmit
      - run: npm run e2e
      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: e2e-diagnostics
          path: |
            playwright-report/
            test-results/
            e2e/*.log
          if-no-files-found: ignore
```

- [ ] **Step 3: Validar o preflight e o contrato TypeScript**

Run: `npx tsc -p e2e/tsconfig.json --noEmit` from repository root.

Expected: PASS.

Run: `npm run e2e` with Docker Desktop stopped.

Expected: failure containing `Docker Desktop is not available`, without tentativa silenciosa de iniciar o servidor ou erro posterior de login.

Run: `npm run e2e` with Docker Desktop running.

Expected: migrations, seed, server readiness and Playwright specs execute; if a spec fails, the output identifies the spec rather than the environment preflight.

- [ ] **Step 4: Commitar o preflight E2E**

```bash
git add e2e/global-setup.ts .github/workflows/ci.yml
git commit -m "test: make E2E environment failures actionable"
```

---

### Task 5: Remover artefatos gerados do controle de versão

**Files:**
- Modify: `.gitignore`
- Remove from index: `test-results/.last-run.json`

**Interfaces:**
- Consumes: artefatos produzidos por `tsc`, Playwright e Jest.
- Produces: builds e testes não alteram o `git status` com arquivos gerados.

- [ ] **Step 1: Adicionar padrões de artefatos ao ignore**

Adicionar ao `.gitignore`:

```gitignore
*.tsbuildinfo
.env.test
playwright-report/
test-results/
blob-report/
```

- [ ] **Step 2: Parar de rastrear o estado da última execução**

Run: `git rm --cached test-results/.last-run.json`

Expected: o arquivo deixa de fazer parte do índice e permanece protegido pelo padrão `test-results/`.

- [ ] **Step 3: Verificar higiene após gerar artefatos**

Run:

```powershell
Push-Location client; npm run build; Pop-Location
Push-Location server; npm run build; Pop-Location
git status --short
git status --short --ignored | rg "dist|tsbuildinfo|test-results|playwright-report|blob-report"
```

Expected: nenhum desses artefatos aparece na saída normal; aparecem apenas como ignorados na segunda verificação. Alterações pré-existentes do usuário continuam intactas.

- [ ] **Step 4: Commitar a higiene do repositório**

```bash
git add .gitignore
git commit -m "chore: ignore generated verification artifacts"
```

---

### Task 6: Versionar a evidência da baseline e atualizar o contexto durável

**Files:**
- Create: `docs/superpowers/baselines/2026-09-01-cantrus-phase0-baseline.md`
- Modify: `C:/freela/contenta-ui/contenta/wiki/Constru Manager Roadmap Recommendations 2026-08.md` or create a dedicated `C:/freela/contenta-ui/contenta/wiki/Cantrus Fase 0 Baseline 2026-09.md`
- Modify: `C:/freela/contenta-ui/contenta/wiki/index.md` when a dedicated page is created
- Modify: `C:/freela/contenta-ui/contenta/log.md`

**Interfaces:**
- Consumes: resultados dos comandos das Tasks 1–5 e a especificação `docs/superpowers/specs/2026-09-01-cantrus-phase0-baseline-design.md`.
- Produces: relatório auditável de verde/bloqueado e uma página wiki ligada ao índice.

- [ ] **Step 1: Criar o relatório versionado de baseline**

Criar o relatório com esta estrutura e resultados reais:

```markdown
# Cantrus Fase 0 — Baseline Técnico

**Data da execução:** 2026-09-01
**Escopo:** setup, qualidade e verificação; sem mudança de domínio.

## Resultados

| Área | Comando | Resultado | Evidência |
|---|---|---|---|
| Cliente | `npm run test` | 5 arquivos e 26 testes aprovados | saída Vitest de 2026-09-01 |
| Cliente | `npm run lint` | código de saída 0 | lint local |
| Cliente | `npm run build` | build concluído; warning de chunk acima de 500 kB | saída Vite |
| Servidor | `npm run build` | `tsc` concluído | saída TypeScript |
| Servidor | `npm test -- --runInBand` | bloqueado por PostgreSQL ausente em `localhost:5432`; teardown de quotes gerou erro secundário | saída Jest |
| E2E | `npm run e2e` | bloqueado antes dos testes porque Docker Desktop não estava disponível | saída Playwright |

## Bloqueios de ambiente

Descrever somente dependências externas ausentes, porta, comando afetado e comando para reproduzir.

## Débitos não bloqueadores

Registrar o warning de chunk do Vite e qualquer resultado de lint/teste que não impeça o fluxo validado.

## Decisão

Indicar se a baseline está pronta para o próximo PR e listar os critérios ainda pendentes.
```

- [ ] **Step 2: Atualizar o wiki sem editar `raw/`**

Criar a página `Cantrus Fase 0 Baseline 2026-09` somente se ela não existir, contendo links para `[[Constru Manager Roadmap Recommendations 2026-08]]`, `[[Constru Manager Livro Caixa e Responsividade]]` e o design/relatório do repositório. Adicionar a página ao `wiki/index.md`. Se a informação couber no roadmap existente, atualizar a página existente e manter o índice sem duplicata.

- [ ] **Step 3: Registrar a sessão**

Adicionar ao final de `C:/freela/contenta-ui/contenta/log.md` uma linha no formato:

Adicionar uma entrada com o timestamp local real, usando o título `Cantrus baseline implementation plan`, e listar apenas as páginas efetivamente tocadas.

- [ ] **Step 4: Verificar links e integridade do relatório**

Run: `rg -n "Cantrus Fase 0|Constru Manager Roadmap|Constru Manager Livro Caixa|baseline|Bloqueios" docs/superpowers/baselines/2026-09-01-cantrus-phase0-baseline.md C:/freela/contenta-ui/contenta/wiki/index.md C:/freela/contenta-ui/contenta/wiki`

Expected: relatório, página wiki e índice apontam para o mesmo ciclo; nenhum arquivo em `raw/` foi modificado.

- [ ] **Step 5: Commitar a evidência no repositório**

```bash
git add docs/superpowers/baselines/2026-09-01-cantrus-phase0-baseline.md
git commit -m "docs: record Cantrus baseline evidence"
```

As alterações no wiki ficam no repositório de conhecimento conforme a política do `AGENTS.md` e não devem ser misturadas com arquivos `raw/`.

---

### Task 7: Verificação final e gate para a próxima fase

**Files:**
- Verify: `README.md`
- Verify: `docs/GUIA_DE_USO.md`
- Verify: `.github/workflows/ci.yml`
- Verify: `docs/superpowers/baselines/2026-09-01-cantrus-phase0-baseline.md`

**Interfaces:**
- Consumes: todas as entregas anteriores.
- Produces: decisão explícita de pronto/bloqueado para iniciar o PR 2 de segurança multiempresa.

- [ ] **Step 1: Executar a sequência completa local**

Run from repository root with Docker Desktop running and PostgreSQL de teste disponível:

```powershell
docker compose -f e2e/docker-compose.test.yml up -d
Push-Location client; npm run lint; npm run test; npm run build; Pop-Location
Push-Location server; npx prisma generate; npx prisma validate; npx prisma migrate deploy; npm run build; npm test -- --runInBand; Pop-Location
npx tsc -p e2e/tsconfig.json --noEmit
npm run e2e
git diff --check
git status --short
```

Expected: cliente e servidor verdes, migrations válidas, E2E executável, diff sem whitespace inválido e apenas alterações intencionais no status.

- [ ] **Step 2: Revisar cobertura contra os critérios da especificação**

Confirmar no relatório que:

- setup documentado cobre instalação, variáveis, migrations, seed e verificação;
- CI tem jobs separados para cliente e servidor;
- PostgreSQL do servidor é efêmero e explícito;
- falha sem Docker é acionável;
- teardown não mascara falha de conexão com IDs indefinidos;
- artefatos gerados não entram no controle de versão;
- não houve migration, modelo novo ou feature de produto.

- [ ] **Step 3: Registrar o gate de sequência**

Se todos os critérios passarem, registrar no relatório: “Baseline pronta para o PR 2 — Segurança multiempresa”. Se PostgreSQL ou Docker continuarem indisponíveis na máquina, registrar exatamente o bloqueio e deixar o PR 2 pendente; não marcar a baseline como verde por inferência.

- [ ] **Step 4: Commitar a verificação final**

```bash
git add docs/superpowers/baselines/2026-09-01-cantrus-phase0-baseline.md
git commit -m "test: close Cantrus baseline verification"
```

## Self-review do plano

- **Cobertura:** cobre a Fase 0 e o PR 1 do PRD: setup, diagnóstico, CI, testes, artefatos e documentação. As Fases 2–6 permanecem fora do escopo.
- **Placeholders:** não há marcadores de conteúdo pendente, instruções vagas ou referências a tarefas sem arquivo/contrato.
- **Consistência:** a URL local de teste é `5433`; a CI usa PostgreSQL efêmero em `5432`; E2E usa Docker Compose; nenhuma dessas superfícies depende implicitamente do banco de desenvolvimento.
- **Segurança:** valores fake são usados apenas em testes; não há instrução para copiar segredos reais para o repositório.
- **Estado atual:** os resultados conhecidos — cliente verde, servidor build verde, servidor Jest bloqueado por PostgreSQL ausente e E2E bloqueado por Docker indisponível — entram no relatório e devem ser revalidados depois das mudanças.
