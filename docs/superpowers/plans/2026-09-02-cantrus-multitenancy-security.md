# Cantrus Multi-Tenant Security Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** impedir leitura, alteração ou exclusão de dados entre organizações e invalidar sessões de usuários desativados.

**Status:** concluído e verificado em 2026-09-03; gate liberado para o PR3.

**Architecture:** manter o JWT como fonte do contexto da organização e aplicar `organizationId` explicitamente nas operações de serviço. Agregados sem coluna própria de tenant serão protegidos pela relação com seu pai (`Sale`/`Installment` via `Quote`, `ExpenseLog` via `Expense`, `StockMovement` via `Product`). Rotas administrativas globais continuarão isoladas e explícitas.

**Tech Stack:** Express 5, TypeScript, Prisma 6, PostgreSQL, Jest 30, Supertest, bcrypt e JWT.

**Spec:** `docs/superpowers/specs/2026-09-02-cantrus-multitenancy-security-design.md`

## Global Constraints

- O tenant de uma rota autenticada vem do JWT validado, nunca do corpo ou query do cliente.
- Buscas por recurso retornam `NOT_FOUND` quando o ID pertence a outro tenant.
- Updates/deletes incluem `id` e `organizationId` na mesma operação sempre que o Prisma permitir.
- `SUPER_ADMIN` mantém acesso global somente nas rotas administrativas explícitas de organizações e provisionamento.
- Endpoints públicos por `publicToken` continuam sem login e limitados ao orçamento identificado pelo token único.
- Não haverá migration neste PR, salvo descoberta de uma lacuna estrutural que torne o isolamento impossível.
- Nenhum teste usará banco de desenvolvimento; integração usa `DATABASE_URL` de teste em `localhost:5433`.
- Valores de Stripe, Cloudinary e Gmail em testes permanecem fake e não sensíveis.

---

### Task 1: Invalidar usuário inativo e token com tenant divergente

**Files:**
- Modify: `server/src/middlewares/authenticate.ts`
- Test: `server/src/middlewares/authenticate.test.ts`
- Test: `server/src/features/auth/auth.routes.test.ts`

**Interfaces:**
- Consumes: `verifyAccessToken(token)` e `prisma.user`.
- Produces: `authenticate(req,res,next): Promise<void>` que injeta um usuário ativo somente quando `id`, `role` e `organizationId` do banco são compatíveis com o JWT.

- [ ] **Step 1: Escrever os testes de falha**

Adicionar casos que mockem somente a consulta de usuário e comprovem:

```ts
it('returns 401 when the token user is inactive', async () => {
  prisma.user.findUnique.mockResolvedValue({ id: 'user-1', role: 'ADMIN', organizationId: 'org-1', isActive: false })
  const token = signAccessToken({ userId: 'user-1', role: 'ADMIN', organizationId: 'org-1', subscriptionStatus: null })
  const req = { headers: { authorization: `Bearer ${token}` } } as AuthenticatedRequest
  const res = mockRes()
  const next = jest.fn() as NextFunction

  await authenticate(req, res, next)

  expect(res.status).toHaveBeenCalledWith(401)
  expect(next).not.toHaveBeenCalled()
})

it('returns 401 when the token organization differs from the database', async () => {
  prisma.user.findUnique.mockResolvedValue({ id: 'user-1', role: 'ADMIN', organizationId: 'org-2', isActive: true })
  const token = signAccessToken({ userId: 'user-1', role: 'ADMIN', organizationId: 'org-1', subscriptionStatus: null })
  const req = { headers: { authorization: `Bearer ${token}` } } as AuthenticatedRequest
  const res = mockRes()
  const next = jest.fn() as NextFunction

  await authenticate(req, res, next)

  expect(res.status).toHaveBeenCalledWith(401)
})
```

Usar `jest.mock('../../lib/prisma')` com `findUnique` controlado e atualizar os casos existentes para `await authenticate(...)`. Adicionar uma regressão de rota que desativa um usuário e confirma `401` em uma chamada protegida com o token emitido antes da desativação.

- [ ] **Step 2: Rodar os testes para confirmar RED**

Run from `server/`: `npm test -- --runInBand src/middlewares/authenticate.test.ts src/features/auth/auth.routes.test.ts`

Expected: os novos casos falham porque o middleware atualmente só valida a assinatura do token.

- [ ] **Step 3: Implementar a consulta ativa no middleware**

Depois de `verifyAccessToken`, consultar apenas `id`, `role`, `organizationId` e `isActive`. Rejeitar com o mesmo corpo `401 UNAUTHORIZED` quando não existir usuário ativo ou quando o papel/organização do banco não coincidir com o token. Manter o middleware sem lançar rejeição não tratada e preservar a assinatura pública `authenticate(req,res,next)`.

- [ ] **Step 4: Rodar os testes para confirmar GREEN**

Run: `npm test -- --runInBand src/middlewares/authenticate.test.ts src/features/auth/auth.routes.test.ts`

Expected: todos os testes desses arquivos passam.

- [ ] **Step 5: Commitar**

```bash
git add server/src/middlewares/authenticate.ts server/src/middlewares/authenticate.test.ts server/src/features/auth/auth.routes.test.ts
git commit -m "fix(auth): reject inactive or moved users"
```

---

### Task 2: Fechar mutações diretas com escopo composto

**Files:**
- Modify: `server/src/features/users/users.controller.ts`
- Modify: `server/src/features/products/products.service.ts`
- Modify: `server/src/features/kits/kits.service.ts`
- Modify: `server/src/features/expenses/expenses.service.ts`
- Modify: `server/src/features/clauses/clauses.service.ts`
- Modify: `server/src/features/quotes/quotes.service.ts`
- Test: `server/src/features/users/` route tests
- Test: `server/src/features/products/products.routes.test.ts`
- Test: `server/src/features/kits/kits.routes.test.ts`
- Test: `server/src/features/expenses/expenses.routes.test.ts`
- Test: `server/src/features/quotes/quotes.routes.test.ts`

**Interfaces:**
- Consumes: `organizationId` já extraído por cada controller.
- Produces: updates/deletes que não podem atingir uma linha de outro tenant mesmo se uma operação anterior ou concorrente alterar o estado.

- [ ] **Step 1: Escrever regressões cross-tenant para mutações**

Em cada suíte de rota, criar uma organização secundária e um registro seu. Com token da organização principal, chamar `PUT/PATCH` e `DELETE` usando o ID secundário e afirmar `404 NOT_FOUND`; depois consultar o registro diretamente com Prisma e afirmar que seus campos e `isActive` não mudaram. Para usuários, cobrir também `PATCH /users/:id/deactivate`.

- [ ] **Step 2: Rodar as regressões para confirmar RED ou identificar cobertura existente**

Run from `server/`: `npm test -- --runInBand src/features/users src/features/products/products.routes.test.ts src/features/kits/kits.routes.test.ts src/features/expenses/expenses.routes.test.ts src/features/quotes/quotes.routes.test.ts`

Expected: cada novo teste falha apenas onde a operação final ainda usa `where: { id }` ou onde falta um filtro de tenant.

- [ ] **Step 3: Aplicar o filtro composto nas operações**

Trocar operações finais por filtros compostos, preservando a semântica atual de erro:

```ts
await prisma.product.update({ where: { id, organizationId }, data })
await prisma.clause.update({ where: { id, organizationId }, data })
await prisma.quote.update({ where: { id, organizationId }, data })
await prisma.user.update({ where: { id: targetId, organizationId: authReq.user.organizationId! }, data: { isActive: false } })
```

Onde a API do Prisma exigir operação não única, usar `updateMany/deleteMany` com `id` e `organizationId`, conferir `count === 1` e retornar o mesmo `NOT_FOUND`. Não permitir que `organizationId` seja alterado por nenhum payload de negócio.

- [ ] **Step 4: Rodar os testes focados e a suíte de features**

Run: `npm test -- --runInBand src/features/users src/features/products/products.routes.test.ts src/features/kits/kits.routes.test.ts src/features/expenses/expenses.routes.test.ts src/features/quotes/quotes.routes.test.ts`

Expected: regressões cross-tenant e testes existentes passam.

- [ ] **Step 5: Commitar**

```bash
git add server/src/features/users server/src/features/products server/src/features/kits server/src/features/expenses server/src/features/clauses server/src/features/quotes
git commit -m "fix(security): scope business mutations by organization"
```

---

### Task 3: Proteger agregados e referências indiretas

**Files:**
- Modify: `server/src/features/quotes/quotes.service.ts`
- Modify: `server/src/features/finance/finance.service.ts`
- Test: `server/src/features/quotes/quotes.routes.test.ts`
- Test: `server/src/features/finance/finance.routes.test.ts`

**Interfaces:**
- Consumes: relações Prisma `Quote -> Sale -> Installment`, `Expense -> ExpenseLog`, `Product -> StockMovement` e os resolvers existentes de preço.
- Produces: rejeição de referências de outro tenant e atualizações financeiras/estoque limitadas ao agregado já autorizado.

- [ ] **Step 1: Escrever testes de referência cruzada**

Adicionar casos que tentem:

```ts
// organização A autenticada; client/product/kit/clause pertencem à B
await request(app).post('/quotes').set(authA).send({ clientId: clientB.id, sections: validSectionsUsingBItems })
expect(res.status).toBe(400)
expect(res.body.code).toBe('CLIENT_NOT_FOUND')

// organização A autenticada; parcela e despesa pertencem à B
await request(app).patch(`/finance/installments/${installmentB.id}/pay`).set(authA)
expect(res.status).toBe(404)
await request(app).patch(`/finance/expense-logs/${expenseLogB.id}/pay`).set(authA)
expect(res.status).toBe(404)
```

Cobrir também alteração de cláusulas com ID de outra organização, aceite de orçamento que referencia itens inexistentes e leitura de transação manual pertencente a B.

- [ ] **Step 2: Rodar os testes para confirmar RED**

Run from `server/`: `npm test -- --runInBand src/features/quotes/quotes.routes.test.ts src/features/finance/finance.routes.test.ts`

Expected: falhas localizadas nos casos em que referências são filtradas silenciosamente ou a operação final não repete o escopo do agregado.

- [ ] **Step 3: Implementar o escopo dos agregados**

Manter a validação existente dos pais e reforçar os pontos finais:

- em `updateClauses`, exigir que o número de cláusulas encontradas seja igual ao número de IDs únicos recebidos;
- em criação/versão/aceite de orçamento, validar cliente, produto, kit e cláusula com `organizationId` dentro da mesma transação quando a operação depender deles;
- em pagamentos, usar `updateMany` com filtro relacional (`id` + organização do pai) e conferir `count` antes de criar a transação automática;
- em remoção/aceite, manter `quote.update/delete` com `id + organizationId`;
- em alertas de estoque, filtrar `updatedProducts` também por `organizationId`;
- em atualizações automáticas de despesas, repetir `organizationId` no filtro da despesa.

- [ ] **Step 4: Rodar os testes focados e verificar GREEN**

Run: `npm test -- --runInBand src/features/quotes/quotes.routes.test.ts src/features/finance/finance.routes.test.ts`

Expected: todos os testes passam sem alterar contratos públicos válidos.

- [ ] **Step 5: Commitar**

```bash
git add server/src/features/quotes/quotes.service.ts server/src/features/finance/finance.service.ts server/src/features/quotes/quotes.routes.test.ts server/src/features/finance/finance.routes.test.ts
git commit -m "fix(security): protect cross-tenant aggregate references"
```

---

### Task 4: Matriz de regressão de autorização e isolamento

**Files:**
- Create: `server/src/features/security/multitenancy.routes.test.ts`
- Test: `server/src/features/organizations/organizations.routes.test.ts`
- Test: `server/src/middlewares/authorize.test.ts`

**Interfaces:**
- Consumes: todas as rotas autenticadas montadas em `server/src/app.ts`.
- Produces: uma suíte de contrato que detecta IDOR, enumeração por ID, mutação cruzada e regressão de papel.

- [ ] **Step 1: Criar fixtures de duas organizações**

No `beforeAll`, criar `orgA`, `orgB`, usuários `ADMIN`, `SALES`, `FINANCE` em A, usuários equivalentes em B e registros representativos de clientes, produtos, kits, despesas, cláusulas, orçamento, venda, parcela, lançamento manual e log de despesa. Emitir tokens somente com os dados dos usuários persistidos.

- [ ] **Step 2: Adicionar a matriz de expectativas**

Testar, no mínimo:

```ts
it.each(['/clients', '/products', '/kits', '/quotes', '/expenses', '/finance/transactions', '/clauses'])(
  'lists only organization A data at %s', async (path) => {
    const response = await request(app).get(path).set('Authorization', `Bearer ${adminTokenA}`)
    expect(response.status).toBe(200)
    expect(JSON.stringify(response.body)).not.toContain(orgBOnlyRecordId)
  },
)

it('returns 404 for organization B resource ids used by A', async () => {
  const response = await request(app)
    .get(`/clients/${clientBId}`)
    .set('Authorization', `Bearer ${adminTokenA}`)
  expect(response.status).toBe(404)

  const update = await request(app)
    .put(`/clients/${clientBId}`)
    .set('Authorization', `Bearer ${adminTokenA}`)
    .send({ name: 'must-not-change' })
  expect(update.status).toBe(404)

  const stored = await prisma.client.findUnique({ where: { id: clientBId } })
  expect(stored?.name).not.toBe('must-not-change')
})

it('does not allow A to pay B installment or expense log', async () => {
  const installment = await request(app)
    .patch(`/finance/installments/${installmentBId}/pay`)
    .set('Authorization', `Bearer ${financeTokenA}`)
  expect(installment.status).toBe(404)

  const expenseLog = await request(app)
    .patch(`/finance/expense-logs/${expenseLogBId}/pay`)
    .set('Authorization', `Bearer ${financeTokenA}`)
  expect(expenseLog.status).toBe(404)
})

it('allows SUPER_ADMIN on explicit organization endpoints only', async () => {
  const organizations = await request(app)
    .get('/organizations')
    .set('Authorization', `Bearer ${superAdminToken}`)
  expect(organizations.status).toBe(200)
  expect(organizations.body.map((org: { id: string }) => org.id)).toEqual(expect.arrayContaining([orgAId, orgBId]))

  const businessRoute = await request(app)
    .get('/clients')
    .set('Authorization', `Bearer ${superAdminToken}`)
  expect(businessRoute.status).toBe(403)
})

it('ignores organizationId overrides in business request bodies', async () => {
  const response = await request(app)
    .post('/clients')
    .set('Authorization', `Bearer ${adminTokenA}`)
    .send({ name: 'Tenant A client', organizationId: orgBId })
  expect(response.status).toBe(201)
  const stored = await prisma.client.findUnique({ where: { id: response.body.id } })
  expect(stored?.organizationId).toBe(orgAId)
})
```

Adicionar teardown que use listas de IDs e não remova dados de outros testes.

- [ ] **Step 3: Rodar a nova suíte e ajustar apenas defeitos reais**

Run from `server/`: `npm test -- --runInBand src/features/security/multitenancy.routes.test.ts`

Expected: PASS depois das correções das Tasks 1–3; qualquer falha deve apontar um endpoint e um registro cruzado específicos.

- [ ] **Step 4: Rodar autorização completa**

Run: `npm test -- --runInBand src/middlewares/authorize.test.ts src/features/security/multitenancy.routes.test.ts src/features/organizations/organizations.routes.test.ts`

Expected: papéis permitidos continuam funcionando, papéis não permitidos retornam `403`, e acesso cross-tenant retorna `404` sem mutação.

- [ ] **Step 5: Commitar**

```bash
git add server/src/features/security server/src/features/organizations/organizations.routes.test.ts server/src/middlewares/authorize.test.ts
git commit -m "test(security): cover multi-tenant isolation matrix"
```

---

### Task 5: Verificação final, documentação e gate para o PR3

**Files:**
- Modify: `docs/superpowers/baselines/2026-09-01-cantrus-phase0-baseline.md`
- Modify: `docs/superpowers/specs/2026-09-02-cantrus-multitenancy-security-design.md`
- Modify: `README.md` only if the security test command is absent

**Interfaces:**
- Consumes: commits e saídas das Tasks 1–4.
- Produces: evidência auditável do PR2 e decisão explícita para iniciar o PR3 — Autenticação e permissões.

- [ ] **Step 1: Rodar a sequência completa com banco de teste**

```powershell
$env:DATABASE_URL='postgresql://postgres:postgres@localhost:5433/constru_manager_test'
Push-Location server
npx prisma generate
npx prisma migrate deploy
npm run build
npm test -- --runInBand
Pop-Location
Remove-Item Env:DATABASE_URL
Push-Location client; npm run lint; npm run test; npm run build; Pop-Location
npx tsc -p e2e/tsconfig.json --noEmit
```

Expected: zero falhas; 401/403/404 esperados aparecem apenas nas asserções dos testes.

- [ ] **Step 2: Executar E2E completo**

Run from repository root with Docker active: `npm run e2e -- --reporter=line`

Expected: todas as specs passam e o ambiente é desmontado pelo teardown.

- [ ] **Step 3: Revisar invariantes de segurança**

Executar `rg -n "organizationId|findUnique|findFirst|findMany|update\(|delete\(" server/src/features server/src/middlewares` e revisar cada operação de domínio para confirmar que o tenant vem do token ou de uma relação previamente escopada. Confirmar que não existe `organizationId` aceito diretamente em schemas de negócio.

- [ ] **Step 4: Registrar a evidência**

Atualizar o relatório com contagens reais dos testes, arquivos cobertos, ausência/presença de migrations e o resultado do E2E. Registrar no wiki `Cantrus Fase 1 PR2 Segurança Multiempresa 2026-09` e atualizar `wiki/index.md` com link para a nova página. Adicionar uma linha de sessão em `contenta/log.md`.

- [ ] **Step 5: Commitar a verificação**

```bash
git add docs/superpowers/baselines/2026-09-01-cantrus-phase0-baseline.md docs/superpowers/specs/2026-09-02-cantrus-multitenancy-security-design.md README.md
git commit -m "test: close Cantrus multi-tenant security"
```

Se todas as verificações passarem, o relatório deve registrar: **“PR2 pronto para o PR3 — Autenticação e permissões.”** Se houver falha, registrar o endpoint, comando e causa sem marcar o gate como verde.

## Execução registrada — 2026-09-03

As Tasks 1–5 foram executadas. O servidor passou em 22 suítes/253 testes e build; o cliente passou em lint, 26 testes e build; o E2E passou em 15/15. Nenhuma migration foi criada. O gate está verde para iniciar o PR3.
