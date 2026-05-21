# Spec: Redesign Despesas Fixas → Despesas (Recorrentes + Avulsas)

**Data:** 2026-05-21  
**Status:** Aprovado

---

## Contexto

A tela "Despesas Fixas" suporta apenas despesas recorrentes mensais. O objetivo é ampliar para um módulo unificado de "Despesas" que suporte tanto despesas recorrentes (ex.: aluguel, salários) quanto despesas avulsas (ex.: boleto único, compra pontual), mantendo ambas visíveis no painel financeiro mensal com possibilidade de marcar como pagas.

---

## Seção 1 — Modelo de Dados

### Renomeações no schema Prisma

O modelo é renomeado semanticamente, mas a tabela no banco é preservada via `@@map` — sem migração de dados:

```prisma
model Expense {
  // renomeado de FixedExpense
  @@map("FixedExpense")
  ...
}

model ExpenseLog {
  // renomeado de FixedExpenseLog
  @@map("FixedExpenseLog")
  ...
}
```

Relação em `Organization`:
- `fixedExpenses FixedExpense[]` → `expenses Expense[]`

Campo em `CashTransaction`:
- `fixedExpenseLogId String? @unique` → `expenseLogId String? @unique`
- `fixedExpenseLog FixedExpenseLog?` → `expenseLog ExpenseLog?`

### Novos campos em `Expense`

```prisma
isRecurring  Boolean   @default(true)
dueDate      DateTime? // obrigatório quando isRecurring=false, null quando true
dueDay       Int?      // passa a ser optional; obrigatório quando isRecurring=true
```

### Regra de negócio — criação de ExpenseLog

| Tipo | Comportamento |
|------|---------------|
| Recorrente (`isRecurring=true`) | Finance service cria log a cada mês consultado (comportamento atual) |
| Avulsa (`isRecurring=false`) | Finance service cria log **somente no mês/ano** do `dueDate`, apenas uma vez |

### Validação cruzada

- `isRecurring=true`: `dueDay` obrigatório (1–28), `dueDate` ignorado/null
- `isRecurring=false`: `dueDate` obrigatório, `dueDay` null

---

## Seção 2 — Backend

### Renomeação de pasta

`server/src/features/fixed-expenses/` → `server/src/features/expenses/`

Arquivos:
- `expenses.service.ts`
- `expenses.controller.ts`
- `expenses.routes.ts`
- `expenses.types.ts`

Router em `app.ts`: `/fixed-expenses` → `/expenses`

### `expenses.types.ts`

Schemas Zod com validação cruzada:

```typescript
// create
z.discriminatedUnion('isRecurring', [
  z.object({ isRecurring: z.literal(true), dueDay: z.number().int().min(1).max(28), dueDate: z.null().optional(), ... }),
  z.object({ isRecurring: z.literal(false), dueDate: z.string().datetime(), dueDay: z.null().optional(), ... }),
])
```

Campos comuns: `name`, `amount`, `category`, `endsAt` (apenas para recorrentes).

### `expenses.service.ts`

- Todas as queries: `prisma.fixedExpense` → `prisma.expense`, `prisma.fixedExpenseLog` → `prisma.expenseLog`
- `createExpense` / `updateExpense`: sem lógica nova, só tipagem atualizada

### `finance.service.ts`

Três pontos de mudança:

1. **Todas as queries**: `prisma.fixedExpense` → `prisma.expense`, `fixedExpenseLog` → `expenseLog`, `fixedExpenseLogId` → `expenseLogId`

2. **Loop de criação de logs** (função `ensureExpenseLogs`):
```typescript
for (const expense of activeExpenses) {
  if (!expense.isRecurring) {
    // Avulsa: só cria log se dueDate cai no mês/ano consultado
    if (!expense.dueDate) continue;
    const d = expense.dueDate;
    if (d.getFullYear() !== year || d.getMonth() + 1 !== month) continue;
  }
  // recorrente: comportamento atual (upsert)
  await prisma.expenseLog.upsert({ ... });
}
```

3. **Campo na resposta**: `fixedExpenseName` → `expenseName`

---

## Seção 3 — Frontend

### Renomeação de pasta

`client/src/features/fixed-expenses/` → `client/src/features/expenses/`

Arquivos renomeados:
- `ExpensesListPage.tsx`
- `ExpenseFormPage.tsx`
- `hooks.ts`, `api.ts`, `types.ts`, `categories.ts`, `index.ts`

### Rotas

| Antes | Depois |
|-------|--------|
| `/fixed-expenses` | `/expenses` |
| `/fixed-expenses/new` | `/expenses/new` |
| `/fixed-expenses/$id/edit` | `/expenses/$id/edit` |

`AppLayout`: link "Despesas Fixas" → "Despesas", rota atualizada.

### `types.ts` (cliente)

```typescript
export interface Expense {
  id: string
  name: string
  amount: number
  isRecurring: boolean
  dueDay: number | null
  dueDate: string | null
  category: string | null
  isActive: boolean
  endsAt: string | null
}
```

### `ExpensesListPage`

**Coluna "Vencimento"**: 
- Recorrente → "Dia 15"
- Avulsa → "23/06/2026"

**Badge de tipo**: chip pequeno ao lado do nome
- "Recorrente" — cor neutra
- "Avulsa" — cor laranja/warning

**Filtro de mês** (seletor mês/ano no topo, ao lado do search):
- Default: sem filtro (mostra tudo)
- Com filtro: mostra recorrentes ativas no período + avulsas cujo `dueDate` cai naquele mês
- Filtro aplicado no lado cliente (dados já carregados)

**Coluna "Válida até"**: visível apenas para recorrentes; avulsas mostram `—`

### `ExpenseFormPage`

**Toggle tipo** no topo (antes de todos os campos):
```
[ Recorrente ]  [ Avulsa ]
```

**Campos por tipo:**

| Campo | Recorrente | Avulsa |
|-------|-----------|--------|
| Dia de Vencimento (1–28) | ✅ obrigatório | ❌ oculto |
| Data de Vencimento (date picker) | ❌ oculto | ✅ obrigatório |
| Válida até | ✅ opcional | ❌ oculto |

Campos comuns: Nome, Valor, Categoria.

**Títulos**: "Nova Despesa" / "Editar Despesa"

### `FinanceDashboardPage`

Campo `fixedExpenseName` → `expenseName` na renderização (linha da tabela de despesas).

---

## Arquivos afetados

| Arquivo | Mudança |
|---------|---------|
| `server/src/prisma/schema.prisma` | Renomear modelos, adicionar campos, `@@map` |
| `server/src/prisma/migrations/...` | Migration: adicionar colunas, renomear campos FK |
| `server/src/features/expenses/` | Nova pasta (renomeada de fixed-expenses) |
| `server/src/features/finance/finance.service.ts` | Queries + lógica de log para avulsas |
| `server/src/app.ts` | Rota `/expenses` |
| `client/src/features/expenses/` | Nova pasta (renomeada de fixed-expenses) |
| `client/src/features/finance/FinanceDashboardPage.tsx` | `expenseName` |
| `client/src/features/finance/types.ts` | `expenseName` |
| `client/src/layouts/AppLayout.tsx` | Link nav |
| `client/src/router.tsx` | Rotas `/expenses` |

---

## Fora de escopo

- Relatório anual por data de vencimento (mencionado como futuro)
- Categorização automática de despesas avulsas
- Recorrência customizada (quinzenal, anual etc.)
- Notificações de vencimento
