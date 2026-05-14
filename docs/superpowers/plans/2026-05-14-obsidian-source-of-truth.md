# Obsidian Source of Truth — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Populate the Obsidian vault at `C:\freela\obsidian\constru\wiki\` with domain indexes and atomic rule pages that document the constru-manager business rules, so Claude and the developer always have a single navigable source of truth.

**Architecture:** Hybrid approach — domain index pages (one per app feature) link to atomic rule pages (one per business rule). No app code changes. All files are markdown in the Obsidian vault.

**Tech Stack:** Markdown, Obsidian `[[wikilink]]` syntax, Graphify for graph indexing.

---

## Task 1: Architecture pages

**Files:**
- Create: `C:\freela\obsidian\constru\wiki\Tech Stack.md`
- Create: `C:\freela\obsidian\constru\wiki\Data Model Overview.md`
- Create: `C:\freela\obsidian\constru\wiki\API Conventions.md`

- [ ] **Step 1: Create Tech Stack.md**

```markdown
---
tags: [architecture]
---
# Tech Stack

## Backend
- Runtime: Node.js + TypeScript
- Framework: Express
- ORM: Prisma (PostgreSQL)
- Auth: JWT via HttpOnly cookie (`cookieParser`)
- File storage: Cloudinary (`server/src/lib/cloudinary.ts`)
- Tests: Jest

## Frontend
- Framework: React 18 + TypeScript
- Build tool: Vite
- Router: React Router
- Forms: react-hook-form + @hookform/resolvers
- Tests: Playwright (E2E in `e2e/`)

## Infrastructure
- Deployment: Vercel (client SPA + server as serverless functions)
- Database: PostgreSQL (external host, URL via `DATABASE_URL` env var)

## Repo structure
- `server/src/features/<domain>/` — domain logic (routes, controller, service, types)
- `client/src/features/<domain>/` — React pages per domain
- `e2e/specs/` — Playwright E2E tests
- `server/src/prisma/schema.prisma` — single source of schema truth
```

- [ ] **Step 2: Create Data Model Overview.md**

```markdown
---
tags: [architecture, data-model]
---
# Data Model Overview

All IDs are CUID strings. All monetary values are **integers in centavos** (R$ 1,00 = 100).

## Core entities

```
Organization
  ├── User[]            (roles: SUPER_ADMIN, ADMIN, SALES, FINANCE)
  ├── Client[]
  ├── Product[]         → KitItem[], QuoteItem[], StockMovement[]
  ├── Kit[]             → KitItem[]
  ├── Quote[]           → QuoteVersion[] → QuoteSection[] → QuoteItem[]
  │                                     → Sale → Installment → CashTransaction
  ├── FixedExpense[]    → FixedExpenseLog[] → CashTransaction
  └── FinanceSettings   (openingBalance)
```

## Key relationships
- `Quote.activeVersionId` → points to the current `QuoteVersion`
- `QuoteItem` belongs to both a `QuoteVersion` and optionally a `QuoteSection`
- `CashTransaction` is created when an `Installment` or `FixedExpenseLog` is paid
- `Organization.nextQuoteNumber` is incremented atomically per new quote (starts at 400)

## See also
- [[Markup Formula]]
- [[Quote Versioning Rules]]
- [[Installment Logic]]
- [[Role Permission Matrix]]
```

- [ ] **Step 3: Create API Conventions.md**

```markdown
---
tags: [architecture, api]
---
# API Conventions

## Route prefixes (from `server/src/app.ts`)
| Prefix            | Router                  |
|-------------------|-------------------------|
| `/auth`           | authRouter              |
| `/clients`        | clientsRouter           |
| `/products`       | productsRouter          |
| `/kits`           | kitsRouter              |
| `/quotes`         | quotesRouter            |
| `/fixed-expenses` | fixedExpensesRouter     |
| `/finance`        | financeRouter           |
| `/users`          | usersRouter             |
| `/organizations`  | organizationsRouter     |

## Auth pattern
Every protected router applies `authenticate` middleware first, then `authorize(...roles)` per route. `authenticate` reads the JWT from the HttpOnly cookie and attaches `req.user`.

## Error handling
Centralized via `server/src/middlewares/errorHandler.ts`. Errors thrown in controllers bubble up there. Standard shape: `{ error: string, code: string }`.

## Multi-tenancy
Every query is scoped by `organizationId` extracted from `req.user`. Users cannot access data from other orgs — enforced in the service layer, not the route layer.

## Monetary values
All prices stored and transmitted as **integers in centavos**. The frontend formats them for display.
```

- [ ] **Step 4: Verify files exist**

```bash
ls "C:\freela\obsidian\constru\wiki\Tech Stack.md" "C:\freela\obsidian\constru\wiki\Data Model Overview.md" "C:\freela\obsidian\constru\wiki\API Conventions.md"
```

Expected: all three paths listed without error.

---

## Task 2: Core domain indexes — Products, Quotes, Finance

**Files:**
- Create: `C:\freela\obsidian\constru\wiki\Products.md`
- Create: `C:\freela\obsidian\constru\wiki\Quotes.md`
- Create: `C:\freela\obsidian\constru\wiki\Finance.md`

- [ ] **Step 1: Create Products.md**

```markdown
---
tags: [domain, products]
---
# Products

Catálogo de materiais e insumos da organização com precificação por markup e controle de estoque.

## Regras de negócio
- [[Markup Formula]] — `finalPrice = basePrice × (1 + markupPercent / 100)`
- [[Stock Movement Rules]] — entradas, saídas e ajustes registrados com motivo
- Estoque mínimo (`minStock`) é opcional; serve como alerta, não como bloqueio

## Campos principais
| Campo          | Tipo          | Descrição                          |
|----------------|---------------|------------------------------------|
| `basePrice`    | Int (centavos)| Custo do produto                   |
| `markupPercent`| Decimal(5,2)  | Percentual de margem               |
| `finalPrice`   | Int (centavos)| Preço de venda calculado           |
| `unit`         | String?       | Unidade (m², un, kg…)              |
| `stockQty`     | Int           | Quantidade atual em estoque        |
| `minStock`     | Int?          | Quantidade mínima desejada         |

## Permissões
- Listar/ver: ADMIN, SALES
- Criar/editar/deletar: ADMIN apenas

## Arquivos no código
- `server/src/features/products/`
- `client/src/features/products/`
```

- [ ] **Step 2: Create Quotes.md**

```markdown
---
tags: [domain, quotes]
---
# Quotes

Orçamentos enviados a clientes, com versões e seções. O fluxo central do negócio.

## Regras de negócio
- [[Quote Versioning Rules]] — cada edição cria uma nova versão imutável
- [[Quote Sections Logic]] — itens agrupados em seções com mão-de-obra própria
- [[Cash Discount Rule]] — desconto padrão de 5% para pagamento à vista
- [[Installment Logic]] — aceite gera Sale com LUMP_SUM ou INSTALLMENTS

## Status do orçamento
```
PENDING_REVIEW → ACCEPTED   (gera Sale + Installments)
             → REJECTED
             → NO_RESPONSE
```

## Campos do Quote
| Campo                | Default         | Descrição                             |
|----------------------|-----------------|---------------------------------------|
| `quoteNumber`        | auto (org +1)   | Sequencial por organização, inicia em 400 |
| `serviceType`        | null            | Tipo de serviço (texto livre)         |
| `cashDiscountPercent`| 5               | % de desconto à vista                 |
| `maxInstallments`    | 3               | Máximo de parcelas                    |
| `validUntil`         | null            | Data de validade                      |

## Permissões
- Listar/criar/ver/versões/duplicar: ADMIN, SALES
- Mudar status / aceitar: ADMIN apenas

## Arquivos no código
- `server/src/features/quotes/`
- `client/src/features/quotes/`
```

- [ ] **Step 3: Create Finance.md**

```markdown
---
tags: [domain, finance]
---
# Finance

Controle financeiro: caixa, DRE, parcelas e despesas fixas.

## Componentes
- **CashTransaction** — registro de entrada ou saída no caixa, gerado automaticamente ao pagar parcela ou despesa fixa
- **FinanceSettings** — saldo de abertura por organização
- **FixedExpense** + **FixedExpenseLog** — despesas recorrentes mensais com acompanhamento de pagamento
- [[Installment Logic]] — parcelas geradas no aceite do orçamento

## Endpoints disponíveis
| Endpoint                          | Descrição                        |
|-----------------------------------|----------------------------------|
| `GET /finance/balance`            | Saldo atual                      |
| `PUT /finance/balance`            | Atualizar saldo de abertura      |
| `GET /finance/summary`            | Resumo financeiro                |
| `GET /finance/cashflow`           | Fluxo de caixa                   |
| `GET /finance/overdue`            | Parcelas/despesas em atraso      |
| `GET /finance/dre`                | DRE                              |
| `PATCH /finance/installments/:id/pay`   | Marcar parcela como paga   |
| `PATCH /finance/expense-logs/:id/pay`   | Marcar despesa fixa como paga |

## Permissões
- Todos os endpoints: ADMIN, FINANCE
- Despesas fixas (CRUD): ADMIN, FINANCE

## Arquivos no código
- `server/src/features/finance/`
- `server/src/features/fixed-expenses/`
- `client/src/features/finance/`
```

- [ ] **Step 4: Verify files exist**

```bash
ls "C:\freela\obsidian\constru\wiki\Products.md" "C:\freela\obsidian\constru\wiki\Quotes.md" "C:\freela\obsidian\constru\wiki\Finance.md"
```

Expected: all three paths listed without error.

---

## Task 3: Core atomic rule pages

**Files:**
- Create: `C:\freela\obsidian\constru\wiki\Markup Formula.md`
- Create: `C:\freela\obsidian\constru\wiki\Quote Versioning Rules.md`
- Create: `C:\freela\obsidian\constru\wiki\Installment Logic.md`
- Create: `C:\freela\obsidian\constru\wiki\Role Permission Matrix.md`

- [ ] **Step 1: Create Markup Formula.md**

```markdown
---
tags: [rule, pricing]
---
# Markup Formula

```
finalPrice = basePrice × (1 + markupPercent / 100)
```

Todos os valores monetários são **inteiros em centavos**. O `finalPrice` é calculado e salvo no cadastro do produto — não é recalculado dinamicamente no orçamento.

Campos no banco: `Product.basePrice` (Int), `Product.markupPercent` (Decimal 5,2), `Product.finalPrice` (Int).

> Decisão: salvar `finalPrice` desnormalizado evita recalcular em listagens e PDFs, ao custo de precisar atualizar manualmente se o markup mudar.

## Veja também
- [[Products]]
- [[Quote Sections Logic]]
```

- [ ] **Step 2: Create Quote Versioning Rules.md**

```markdown
---
tags: [rule, quotes]
---
# Quote Versioning Rules

Cada edição de orçamento cria um novo `QuoteVersion` — versões anteriores são imutáveis.

## Fluxo
1. `POST /quotes/:id/versions` cria um novo `QuoteVersion` com `version = max + 1`
2. `Quote.activeVersionId` é atualizado para o novo ID
3. A versão anterior permanece no banco para histórico

## Campos da versão
| Campo       | Descrição                                      |
|-------------|------------------------------------------------|
| `version`   | Número incremental (1, 2, 3…)                  |
| `subtotal`  | Soma dos `lineTotal` de todos os itens         |
| `laborCost` | Mão-de-obra total da versão                    |
| `discount`  | Desconto total                                 |
| `total`     | `subtotal + laborCost - discount`              |

## Fórmula de totais
```typescript
// server/src/features/quotes/quotes.service.ts
function computeVersionTotals(lineTotals, laborCost, discount) {
  const subtotal = lineTotals.reduce((s, t) => s + t, 0)
  return { subtotal, total: subtotal + laborCost - discount }
}
```

## Permissões
ADMIN e SALES podem criar versões. Só ADMIN pode mudar o status.

## Veja também
- [[Quotes]]
- [[Quote Sections Logic]]
```

- [ ] **Step 3: Create Installment Logic.md**

```markdown
---
tags: [rule, finance, sales]
---
# Installment Logic

O aceite de um orçamento (`POST /quotes/:id/accept`) cria um `Sale` e suas `Installment`s.

## Tipos de pagamento

**LUMP_SUM** — pagamento único
- `downPayment = 0`
- Uma única `Installment` com o valor total

**INSTALLMENTS** — parcelado
- `downPayment` opcional (entrada)
- Saldo dividido em até `Quote.maxInstallments` parcelas (padrão: 3)
- Cada parcela tem `dueDate`, `amount` e `status`

## Status das parcelas
```
PENDING → PAID   (via PATCH /finance/installments/:id/pay)
        → OVERDUE (definido pela lógica de negócio, não automático)
```

## Efeito do pagamento
Ao pagar uma `Installment`, uma `CashTransaction` do tipo `INCOME` é criada e linkada via `installment.transaction`.

## Campos do Sale
| Campo         | Descrição                              |
|---------------|----------------------------------------|
| `paymentType` | LUMP_SUM ou INSTALLMENTS              |
| `downPayment` | Entrada em centavos (0 para à vista)   |
| `total`       | Valor total da venda                   |

## Veja também
- [[Quotes]]
- [[Finance]]
- [[Cash Discount Rule]]
```

- [ ] **Step 4: Create Role Permission Matrix.md**

```markdown
---
tags: [rule, auth]
---
# Role Permission Matrix

Roles definidas em `server/src/prisma/schema.prisma`. Aplicadas via `authorize(...roles)` por rota.

## Matriz

| Recurso                     | SUPER_ADMIN | ADMIN | SALES | FINANCE |
|-----------------------------|:-----------:|:-----:|:-----:|:-------:|
| Organizations (CRUD)        | ✓           |       |       |         |
| Users (CRUD)                |             | ✓     |       |         |
| Clients (listar/criar/editar)|            | ✓     | ✓     |         |
| Clients (deletar)           |             | ✓     |       |         |
| Products (listar/ver)       |             | ✓     | ✓     |         |
| Products (criar/editar/del) |             | ✓     |       |         |
| Kits (listar/ver)           |             | ✓     | ✓     |         |
| Kits (criar/editar/del)     |             | ✓     |       |         |
| Quotes (listar/criar/ver)   |             | ✓     | ✓     |         |
| Quotes (versões/duplicar)   |             | ✓     | ✓     |         |
| Quotes (status/aceitar)     |             | ✓     |       |         |
| Fixed Expenses (CRUD)       |             | ✓     |       | ✓       |
| Finance (todos endpoints)   |             | ✓     |       | ✓       |

## Notas
- SUPER_ADMIN não pertence a nenhuma organização — gerencia o sistema
- Um usuário tem exatamente um role (não cumulativo)
- `isActive: false` bloqueia login independente do role

## Veja também
- [[Auth & Roles]]
- [[API Conventions]]
```

- [ ] **Step 5: Verify files exist**

```bash
ls "C:\freela\obsidian\constru\wiki\Markup Formula.md" "C:\freela\obsidian\constru\wiki\Quote Versioning Rules.md" "C:\freela\obsidian\constru\wiki\Installment Logic.md" "C:\freela\obsidian\constru\wiki\Role Permission Matrix.md"
```

Expected: all four paths listed without error.

---

## Task 4: Secondary domain indexes

**Files:**
- Create: `C:\freela\obsidian\constru\wiki\Kits.md`
- Create: `C:\freela\obsidian\constru\wiki\Clients.md`
- Create: `C:\freela\obsidian\constru\wiki\Organizations.md`
- Create: `C:\freela\obsidian\constru\wiki\Auth & Roles.md`

- [ ] **Step 1: Create Kits.md**

```markdown
---
tags: [domain, kits]
---
# Kits

Agrupamentos de produtos vendidos como conjunto. Facilitam a montagem de orçamentos recorrentes.

## Estrutura
- `Kit` tem muitos `KitItem`
- Cada `KitItem` referencia um `Product` e uma `quantity`
- `Kit.totalPrice` é a soma dos `finalPrice × quantity` dos itens

## Uso em orçamentos
Um `QuoteItem` pode referenciar um `Kit` (via `kitId`) em vez de um produto individual. Ao adicionar um kit ao orçamento, o preço é fixado no momento da inclusão.

## Permissões
- Listar/ver: ADMIN, SALES
- Criar/editar/deletar: ADMIN apenas

## Arquivos no código
- `server/src/features/kits/`
- `client/src/features/kits/`

## Veja também
- [[Products]]
- [[Quote Sections Logic]]
```

- [ ] **Step 2: Create Clients.md**

```markdown
---
tags: [domain, clients]
---
# Clients

Clientes da organização. Cada orçamento pertence a um cliente.

## Campos principais
| Campo        | Descrição                                     |
|--------------|-----------------------------------------------|
| `taxId`      | CNPJ — único por organização                  |
| `nationalId` | CPF (opcional)                                |
| `name`       | Razão social ou nome                          |
| `address`    | Endereço (texto livre)                        |
| `zipCode`    | CEP                                           |
| `email`      | E-mail de contato                             |
| `phone`      | Telefone                                      |

## Constraint de unicidade
`(taxId, organizationId)` — mesmo CNPJ não pode aparecer duas vezes na mesma org.

## Permissões
- Listar/criar/ver/editar: ADMIN, SALES
- Deletar: ADMIN apenas

## Arquivos no código
- `server/src/features/clients/`
- `client/src/features/clients/`
```

- [ ] **Step 3: Create Organizations.md**

```markdown
---
tags: [domain, organizations]
---
# Organizations

Unidade de multi-tenancy. Todos os dados do sistema pertencem a uma organização.

## Campos principais
| Campo             | Descrição                                    |
|-------------------|----------------------------------------------|
| `name`            | Nome da empresa                              |
| `logoUrl`         | URL da logo (Cloudinary)                     |
| `address`         | Endereço                                     |
| `email`           | E-mail da organização                        |
| `phone`           | Telefone                                     |
| `nextQuoteNumber` | Contador sequencial de orçamentos (inicia 400)|
| `isActive`        | Org desativada bloqueia acesso               |

## Isolamento
Cada query no servidor extrai `organizationId` do `req.user` e filtra por ele. Não há vazamento entre orgs.

## Permissões
- Gerenciar organizações: SUPER_ADMIN apenas
- Configurações da própria org: ADMIN

## Arquivos no código
- `server/src/features/organizations/`
- `client/src/features/organizations/`

## Veja também
- [[Role Permission Matrix]]
- [[API Conventions]]
```

- [ ] **Step 4: Create Auth & Roles.md**

```markdown
---
tags: [domain, auth]
---
# Auth & Roles

Autenticação via JWT em cookie HttpOnly. Autorização por role por rota.

## Fluxo de autenticação
1. `POST /auth/login` valida email/password → retorna JWT em cookie `httpOnly`
2. Cada request seguinte inclui o cookie automaticamente
3. `authenticate` middleware lê o cookie, verifica o JWT, popula `req.user`
4. `authorize(...roles)` middleware verifica se `req.user.role` está na lista

## Roles
Veja [[Role Permission Matrix]] para a matriz completa.

- **SUPER_ADMIN** — acesso ao sistema inteiro, sem org
- **ADMIN** — acesso completo dentro da org
- **SALES** — foco em clientes, produtos (leitura) e orçamentos
- **FINANCE** — foco em financeiro e despesas fixas

## Bloqueio de conta
`User.isActive = false` impede login. A senha é armazenada como hash (`passwordHash`).

## Arquivos no código
- `server/src/features/auth/`
- `server/src/middlewares/authenticate.ts`
- `server/src/middlewares/authorize.ts`
```

- [ ] **Step 5: Verify files exist**

```bash
ls "C:\freela\obsidian\constru\wiki\Kits.md" "C:\freela\obsidian\constru\wiki\Clients.md" "C:\freela\obsidian\constru\wiki\Organizations.md" "C:\freela\obsidian\constru\wiki\Auth & Roles.md"
```

Expected: all four paths listed without error.

---

## Task 5: Secondary atomic rule pages

**Files:**
- Create: `C:\freela\obsidian\constru\wiki\Quote Sections Logic.md`
- Create: `C:\freela\obsidian\constru\wiki\Cash Discount Rule.md`
- Create: `C:\freela\obsidian\constru\wiki\Stock Movement Rules.md`

- [ ] **Step 1: Create Quote Sections Logic.md**

```markdown
---
tags: [rule, quotes]
---
# Quote Sections Logic

Um `QuoteVersion` pode ter múltiplas `QuoteSection`s. Cada seção agrupa itens e tem sua própria mão-de-obra.

## Estrutura
```
QuoteVersion
  subtotal = soma de todas as seções
  laborCost = soma dos laborCost de todas as seções
  total = subtotal + laborCost - discount

QuoteSection
  name (texto livre, ex: "Hidráulica", "Elétrica")
  subtotal = soma dos lineTotal dos itens da seção
  laborCost = mão-de-obra específica desta seção
  order = ordem de exibição (inteiro, crescente)
  items[] → QuoteItem (com sectionId = esta seção)
```

## QuoteItem
- Pode referenciar um `Product` (via `productId`) ou um `Kit` (via `kitId`), nunca os dois
- `unitPrice` e `lineTotal` são fixados no momento da criação do item
- `lineTotal = unitPrice × quantity`

## Seções são opcionais?
`QuoteItem.sectionId` é nullable — itens sem seção existem mas a UI atual sempre cria seções.

## Veja também
- [[Quotes]]
- [[Quote Versioning Rules]]
- [[Markup Formula]]
```

- [ ] **Step 2: Create Cash Discount Rule.md**

```markdown
---
tags: [rule, quotes, finance]
---
# Cash Discount Rule

Orçamentos têm um campo `cashDiscountPercent` (padrão: **5%**) que representa o desconto oferecido para pagamento à vista.

## Onde é aplicado
- Exibido no PDF do orçamento como "Desconto à vista"
- No aceite via LUMP_SUM, o desconto pode ser aplicado pelo ADMIN

## Configurabilidade
O campo é por-orçamento — pode ser alterado antes do aceite. Não é um parâmetro global da organização.

> Decisão: desconto por-orçamento (não global) para permitir negociação caso a caso.

## Veja também
- [[Quotes]]
- [[Installment Logic]]
```

- [ ] **Step 3: Create Stock Movement Rules.md**

```markdown
---
tags: [rule, products, stock]
---
# Stock Movement Rules

Toda alteração de estoque é registrada como um `StockMovement` com tipo e motivo.

## Tipos de movimento
| Tipo         | Efeito em `stockQty` | Quando ocorre                        |
|--------------|----------------------|--------------------------------------|
| `INFLOW`     | +quantidade          | Compra / recebimento de mercadoria   |
| `OUTFLOW`    | -quantidade          | Saída / uso em obra                  |
| `ADJUSTMENT` | ±quantidade          | Correção manual de inventário        |

## Campos do StockMovement
| Campo       | Descrição                              |
|-------------|----------------------------------------|
| `quantity`  | Quantidade movimentada (sempre positivo)|
| `reason`    | Texto obrigatório explicando o motivo  |
| `createdAt` | Timestamp automático                   |

## Estoque mínimo
`Product.minStock` é informativo — o sistema não bloqueia vendas abaixo do mínimo, apenas alerta (via `StockWarning` retornado pelo serviço de quotes).

## Veja também
- [[Products]]
- [[Quotes]]
```

- [ ] **Step 4: Verify files exist**

```bash
ls "C:\freela\obsidian\constru\wiki\Quote Sections Logic.md" "C:\freela\obsidian\constru\wiki\Cash Discount Rule.md" "C:\freela\obsidian\constru\wiki\Stock Movement Rules.md"
```

Expected: all three paths listed without error.

---

## Task 6: Update wiki/index.md

**Files:**
- Modify: `C:\freela\obsidian\constru\wiki\index.md`

- [ ] **Step 1: Replace index.md with full catalog**

```markdown
# Wiki Index

This is the catalog of every page in your wiki. Claude updates it automatically.

---

## Architecture

- [[Tech Stack]] — runtime, frameworks, infra e estrutura do repo
- [[Data Model Overview]] — mapa das entidades e relações principais
- [[API Conventions]] — prefixos de rotas, auth pattern, multi-tenancy, formatos

## Domains

- [[Products]] — catálogo de materiais com markup e estoque
- [[Kits]] — agrupamentos de produtos para orçamentos
- [[Quotes]] — orçamentos com versões, seções e fluxo de status
- [[Finance]] — caixa, DRE, parcelas e despesas fixas
- [[Clients]] — clientes da organização
- [[Organizations]] — unidade de multi-tenancy
- [[Auth & Roles]] — autenticação JWT e permissões por role

## Rules

- [[Markup Formula]] — cálculo de preço de venda a partir do custo
- [[Quote Versioning Rules]] — cada edição cria uma versão imutável
- [[Quote Sections Logic]] — seções agrupam itens e acumulam mão-de-obra
- [[Cash Discount Rule]] — desconto padrão de 5% para pagamento à vista
- [[Installment Logic]] — LUMP_SUM vs INSTALLMENTS, ciclo de vida das parcelas
- [[Stock Movement Rules]] — INFLOW, OUTFLOW, ADJUSTMENT com motivo obrigatório
- [[Role Permission Matrix]] — quem pode fazer o quê em cada endpoint

---

*Mantido pelo Claude via `/wiki-brain`. Não editar manualmente.*
```

- [ ] **Step 2: Verify and commit plan to constru-manager repo**

Confirm `C:\freela\obsidian\constru\wiki\index.md` was updated, then commit the plan doc:

```bash
cd C:\freela\constru-manager && git add docs/superpowers/plans/2026-05-14-obsidian-source-of-truth.md && git commit -m "docs: add obsidian source-of-truth implementation plan"
```

---

## Task 7: Run Graphify rebuild and verify

- [ ] **Step 1: Run rebuild**

```bash
python -m graphify update "C:\freela\obsidian\constru"
```

Expected output: something like `Rebuilt: N nodes, M edges, K communities` with N > 30.

- [ ] **Step 2: Update lastRebuild in config**

Edit `C:\Users\PAULO CESAR\.claude\skills\wiki-brain\config.json` — set `"lastRebuild": "2026-05-14"`.

- [ ] **Step 3: Append to log.md**

Append to `C:\freela\obsidian\constru\log.md`:

```
## [2026-05-14 HH:MM] session | initial wiki population complete
Touched: Tech Stack, Data Model Overview, API Conventions, Products, Kits, Quotes, Finance, Clients, Organizations, Auth & Roles, Markup Formula, Quote Versioning Rules, Quote Sections Logic, Cash Discount Rule, Installment Logic, Stock Movement Rules, Role Permission Matrix
```

- [ ] **Step 4: Verify in Obsidian**

Open Obsidian at `C:\freela\obsidian\constru`. Confirm:
- Graph view shows interconnected pages
- Clicking `[[Markup Formula]]` from Products.md navigates correctly
- `wiki/index.md` shows all 17 pages listed
