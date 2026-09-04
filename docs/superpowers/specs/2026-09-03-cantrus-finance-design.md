# Cantrus Fase 3 — Venda, recebimentos e despesas

**Data:** 2026-09-03
**Base:** PR5 endurecido (`f376484`)  
**Fonte:** `C:\Users\PAULO CESAR\Desktop\PRD_CANTRUS_V0.1.md`

## Objetivo

Fechar o ciclo comercial-financeiro sem duplicidade: um orçamento aceito vira uma venda consistente, pagamentos totais ou parciais atualizam o saldo em aberto, despesas entram no fluxo previsto/realizado e o painel reconcilia com os lançamentos que o usuário consegue consultar.

## Decisões de domínio

- Todos os valores permanecem em centavos inteiros (`Int`); nenhuma operação financeira usa `float`.
- A conversão do orçamento é serializada pelo bloqueio da linha de `Quote`. O índice único existente em `Sale.quoteId` continua sendo a última barreira contra venda duplicada.
- `downPayment` é o valor de entrada acordado no contrato. Ele só reduz o saldo quando um pagamento real for registrado; aceitar a venda não inventa recebimento.
- Parcelamento exige ao menos uma parcela e `downPayment + soma(parcelas) === Sale.total`. À vista mantém compatibilidade com a API atual e não cria parcelas.
- `SalePayment` é o livro de recebimentos: pode apontar para uma parcela ou para a venda como um todo. O valor pago é acumulado em `Sale.paidAmount` e, quando aplicável, `Installment.paidAmount`.
- Uma parcela fica `PAID` somente quando `paidAmount === amount`; enquanto há saldo, permanece pendente ou é apresentada como vencida pela data. Pagamento parcial nunca gera `CashTransaction` acima do valor recebido.
- Cada recebimento cria exatamente uma `CashTransaction` automática ligada por `salePaymentId`. A unicidade desse vínculo impede duplicação do lançamento de caixa.
- `Idempotency-Key` é obrigatório nas novas rotas de pagamento e é armazenado por organização; a repetição da mesma chave devolve o pagamento já existente sem novo lançamento.
- O status de vencido é derivado de `dueDate`, `paidAmount` e relógio atual nas consultas. Assim, o painel não depende de um job para reconhecer atraso.
- Alterações financeiras relevantes geram `AuditEvent` sem IP, user-agent, senha ou payload sensível: conversão de venda, recebimento, despesa, pagamento de despesa, saldo inicial e lançamento manual.
- A migration cria `SalePayment` para cada recebimento legado de parcela já ligado a `CashTransaction`, recalcula os contadores e vincula o caixa existente sem mudar sua origem histórica. Registros novos começam com contadores zero.

## Modelo de dados

### `Sale`

Adicionar `paidAmount Int @default(0)` e relação `payments SalePayment[]`.

### `Installment`

Adicionar `paidAmount Int @default(0)` e relação `payments SalePayment[]`. O campo `status` existente continua sendo mantido para compatibilidade, mas respostas financeiras usam o status derivado.

### `SalePayment`

```text
id, organizationId, saleId, installmentId?, amount, paidAt, method?, note?, idempotencyKey?, createdById?, createdAt
```

Restrições:

- `amount > 0`;
- `amount <= saldo` do alvo dentro da transação;
- `@@unique([organizationId, idempotencyKey])` para chaves não nulas;
- relação opcional com `Installment`, obrigatória com `Sale`;
- índice por organização/data e por venda/data.

### `CashTransaction`

Adicionar `salePaymentId String? @unique` e relação `salePayment`. O `origin` dos recebimentos será `SALE_PAYMENT`; registros automáticos continuam não editáveis.

### `AuditEvent`

```text
id, organizationId, actorUserId?, action, entityType, entityId, metadata?, createdAt
```

`metadata` contém apenas dados operacionais mínimos, por exemplo `amount`, `remainingAmount` ou `paymentType`. Índices por organização/data e entidade tornam o histórico consultável.

## Contratos de API

As rotas permanecem restritas a `ADMIN` e `FINANCE`.

### Recebimentos

- `POST /finance/installments/:id/payments` — body `{ amount, paidAt?, method?, note? }`, header `Idempotency-Key`.
- `POST /finance/sales/:id/payments` — mesmo body, para entrada/recebimento sem parcela.
- `PATCH /finance/installments/:id/pay` — compatibilidade: registra o saldo restante como pagamento único.
- `GET /finance/receivables?from&to&clientId&clientName&status` — parcelas/vendas com valor, pago, saldo, vencimento, cliente e situação.

Os endpoints retornam `payment`, alvo atualizado e `remainingAmount`. Erros de negócio são explícitos: `PAYMENT_TOO_LARGE`, `IDEMPOTENCY_KEY_REQUIRED`, `IDEMPOTENCY_CONFLICT`, `ALREADY_PAID` e `NOT_FOUND`.

### Painel financeiro

`GET /finance/summary` preserva `month`/`year` para os consumidores atuais e passa a retornar `metrics`:

```text
sold             = soma de Sale.total criada no período
received         = soma de SalePayment.amount pago no período
toReceive        = saldo de todas as vendas aceitas/client-accepted ativas
overdue          = saldo de parcelas vencidas e não quitadas
expensesProjected = despesas previstas no período
expensesRealized  = CashTransaction EXPENSE no período
estimatedProfit   = sold - expensesProjected
```

Quando filtros `from`, `to`, `clientId`, `clientName` ou `status` forem enviados, vendas/parcelas e métricas usam o mesmo conjunto filtrado. Para uma entrada ou venda sem vencimento, o período de recebíveis usa a data de criação da venda como referência. O painel também retorna as linhas de recebíveis usadas para conferir cada total.

### Histórico

`GET /finance/audit?from&to&entityType` lista eventos da organização do usuário, sem expor metadata de segurança ou registros de outra organização.

## Direção visual Impeccable

- Superfície clara, alto contraste e hierarquia restrained Cantrus; os números e o saldo aparecem antes das explicações.
- Cabeçalho com período/filtros compactos; métricas em cards sem gradientes ou decoração genérica.
- Recebíveis como tabela desktop e cards empilhados em 390px, com saldo pendente como informação principal.
- Ação `Registrar recebimento` abre modal curto, com valor restante pré-preenchido, validação imediata e confirmação de resultado.
- Estados vazios, erro e sucesso explicam o próximo passo; foco de teclado e labels explícitos permanecem obrigatórios.

## Critérios verificáveis

- Duas conversões concorrentes criam uma venda e zero duplicatas.
- Parcelamento inválido é rejeitado antes de persistir venda; parcela válida fecha exatamente o total.
- Pagamento parcial atualiza saldo, não marca cedo como pago e gera um único caixa; pagamento final marca a parcela.
- Repetição de `Idempotency-Key` não cria segundo pagamento/caixa.
- Vencidos, recebidos, a receber, despesas e lucro do painel reconciliam com as linhas retornadas.
- Filtros não atravessam organizações.
- Eventos financeiros relevantes ficam auditáveis e não contêm segredos.
- Desktop, mobile 390px, testes de cliente, testes de servidor, build e E2E passam.
