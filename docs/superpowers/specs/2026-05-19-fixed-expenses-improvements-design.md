# Fixed Expenses Improvements — Design Spec

**Date:** 2026-05-19
**Project:** Cantrus (constru-manager)
**Scope:** Bug fix + 4 melhorias na tela de Despesas Fixas

---

## Contexto

A tela de Despesas Fixas apresenta um bug onde despesas deletadas continuam aparecendo no financeiro mensal. Além disso, o gestor identificou 4 oportunidades de melhoria: ordenação por dia de vencimento, categorias padronizadas, data limite para despesas temporárias e barra de busca.

---

## Bug Fix — Despesas deletadas aparecem no financeiro

**Causa:** Em `finance.service.ts`, a query `expenseLogs` filtra por `organizationId` mas não por `isActive: true`. Logs de despesas desativadas continuam sendo retornados.

**Correção:** Adicionar `isActive: true` ao `where.fixedExpense` na query de `expenseLogs` em `getFinanceSummary`.

```typescript
// Antes
where: { month, year, fixedExpense: { organizationId } }

// Depois
where: { month, year, fixedExpense: { organizationId, isActive: true } }
```

Uma linha. Sem migration. Sem impacto em outras queries.

---

## Feature 1 — Ordenação por coluna (clicável)

**Localização:** `client/src/features/fixed-expenses/FixedExpensesListPage.tsx`

**Comportamento:**
- Estado local `sort: { key: 'name' | 'dueDay', dir: 'asc' | 'desc' }`, default `{ key: 'dueDay', dir: 'asc' }`
- Clicar no cabeçalho da coluna ativa: alterna entre `asc` ↔ `desc`
- Clicar em coluna diferente: muda `key` e reseta para `asc`
- Ícone indicativo no cabeçalho: `↑` (asc), `↓` (desc), sem ícone nas colunas inativas
- Ordenação aplicada sobre o array já carregado — sem nova chamada ao backend

**Colunas clicáveis:** Nome, Dia Venc.
**Colunas não clicáveis:** Valor, Categoria, Ações (e "Válida até" quando existir)

---

## Feature 2 — Barra de busca

**Localização:** `client/src/features/fixed-expenses/FixedExpensesListPage.tsx`

**Comportamento:**
- Input de texto acima da tabela, placeholder "Buscar por nome..."
- Estado local `search: string`, default `''`
- Filtra client-side por `name` (case-insensitive, `includes`)
- Visível apenas quando há pelo menos 1 despesa cadastrada
- Busca e ordenação são independentes e cumulativas (busca filtra, sort ordena o resultado filtrado)

---

## Feature 3 — Categorias predefinidas

**Sem mudança no banco** — campo `category String?` já existe; continua sendo string.

### Lista de categorias

| Valor salvo | Label exibido |
|-------------|---------------|
| `Imposto` | Imposto |
| `Financiamento` | Financiamento |
| `Contabilidade` | Contabilidade |
| `Utilidades` | Utilidades |
| `Mensalidade` | Mensalidade |
| `Aluguel` | Aluguel |
| `Pessoal` | Pessoal |
| `Seguro` | Seguro |
| `Outros` | Outros (digitar) |

**Constante exportável:**
```typescript
// client/src/features/fixed-expenses/categories.ts
export const FIXED_EXPENSE_CATEGORIES = [
  'Imposto', 'Financiamento', 'Contabilidade', 'Utilidades',
  'Mensalidade', 'Aluguel', 'Pessoal', 'Seguro',
] as const

export type FixedExpenseCategory = typeof FIXED_EXPENSE_CATEGORIES[number] | 'Outros'
```

**Formulário (`FixedExpenseFormPage.tsx`):**
- Campo `category` vira `<select>` com as 9 opções + opção vazia "Sem categoria"
- Quando "Outros" é selecionado, aparece `<input type="text">` logo abaixo para digitar livremente
- O valor salvo é o texto digitado em "Outros" (não a string "Outros")
- **Retrocompatibilidade:** ao editar uma despesa com categoria fora da lista (ex: "Boleto de Compra"), o select mostra "Outros" e o input pré-preenche com o valor atual

**Detecção de "Outros":**
```typescript
const isOtherCategory = (cat: string | null) =>
  cat !== null && !(FIXED_EXPENSE_CATEGORIES as readonly string[]).includes(cat)
```

---

## Feature 4 — Data limite (`endsAt`)

### Schema

```prisma
model FixedExpense {
  // campos existentes...
  endsAt    DateTime?   // novo campo opcional
}
```

Migration: `prisma migrate dev --name add-fixed-expense-ends-at`

### Backend

**`fixed-expenses.types.ts`:** adicionar `endsAt` ao create e update schema:
```typescript
endsAt: z.string().datetime().optional().nullable(),
```

**`fixed-expenses.service.ts`:** passar `endsAt` no create e update.

**`finance.service.ts` — auto-desativação:** no loop de upsert de logs em `getFinanceSummary`, antes de criar o log, verificar se `expense.endsAt` é anterior ao início do mês sendo processado. Se sim, desativar a despesa e pular a criação do log:

```typescript
for (const expense of activeExpenses) {
  if (expense.endsAt && expense.endsAt < monthStart) {
    await prisma.fixedExpense.update({
      where: { id: expense.id },
      data: { isActive: false },
    })
    continue
  }
  await prisma.fixedExpenseLog.upsert({ ... })
}
```

### Frontend

**Formulário (`FixedExpenseFormPage.tsx`):**
- Campo `<input type="date">` "Válida até (opcional)" — deixar em branco = sem limite
- Enviado como string ISO ao backend, ou `null` se vazio

**Listagem (`FixedExpensesListPage.tsx`):**
- Nova coluna "Válida até" exibindo o badge:
  - Sem data: `—`
  - Com data, > 30 dias: badge cinza `até DD/MM/AAAA`
  - Com data, ≤ 30 dias: badge laranja `até DD/MM/AAAA`

**Tipo frontend (`fixed-expenses/types.ts`):**
```typescript
export interface FixedExpense {
  id: string
  name: string
  amount: number
  dueDay: number
  category: string | null
  endsAt: string | null  // novo
}
```

---

## Arquivos afetados

| Arquivo | Ação |
|---------|------|
| `server/src/prisma/schema.prisma` | Adicionar `endsAt DateTime?` ao model `FixedExpense` |
| `server/src/features/fixed-expenses/fixed-expenses.types.ts` | Adicionar `endsAt` ao create/update schema |
| `server/src/features/fixed-expenses/fixed-expenses.service.ts` | Passar `endsAt` no create/update |
| `server/src/features/finance/finance.service.ts` | Bug fix (1 linha) + auto-desativação por `endsAt` |
| `client/src/features/fixed-expenses/categories.ts` | Criar — lista de categorias |
| `client/src/features/fixed-expenses/FixedExpenseFormPage.tsx` | Select de categorias + campo endsAt |
| `client/src/features/fixed-expenses/FixedExpensesListPage.tsx` | Sort clicável + busca + coluna endsAt |
| `client/src/features/fixed-expenses/types.ts` | Adicionar `endsAt` (criar se não existir) |

---

## Fora do escopo

- Categorias gerenciáveis pelo admin (CRUD de categorias)
- Notificações push para despesas prestes a vencer
- Paginação na listagem de despesas fixas
- Histórico de pagamentos por despesa
