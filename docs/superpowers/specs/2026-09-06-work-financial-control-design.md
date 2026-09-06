# Controle financeiro completo da obra

## Objetivo

Permitir que uma obra concentre o custo contratado, os pagamentos reais e um fechamento financeiro preservado, mesmo quando ela foi criada sem orçamento comercial.

## Escopo aprovado

- Completar cada gasto com fornecedor, quantidade, unidade, valor unitário, competência e vencimento.
- Registrar vários pagamentos parciais por gasto, com data e reflexo individual no Livro Caixa.
- Preservar versões do orçamento de custo e comparar a versão-base com o realizado.
- Exibir uma conferência financeira com pendências de pagamento e comprovantes ausentes.
- Fechar financeiramente a obra em uma versão imutável e manter o painel operacional vivo.
- Permitir anexar um comprovante durante o cadastro do gasto usando o upload privado já existente.
- Vincular posteriormente uma obra independente a uma venda aceita que ainda não possua obra.
- Incluir fornecedor, composição, pagamentos e snapshot de fechamento no relatório PDF e no CSV.

## Modelo de dados

`WorkCost` continua sendo o compromisso total. Recebe `supplierName`, `quantity` decimal, `unit`, `unitAmount` e `incurredAt`. `WorkCostPayment` representa cada desembolso e possui valor, data, chave idempotente e uma transação de caixa exclusiva. O status do custo é derivado do saldo: `COMMITTED` até a quitação, `PAID` quando a soma dos pagamentos alcança o total e `CANCELLED` quando cancelado sem pagamentos; um gasto com pagamentos só pode ser cancelado após estorno explícito de cada pagamento.

`WorkBudgetRevision` armazena uma fotografia JSON das linhas atuais, total, número sequencial e observação. A primeira versão é a linha de base; versões posteriores documentam mudanças sem substituir a comparação histórica.

`WorkFinancialClosure` armazena uma fotografia JSON do resumo, gastos, pagamentos, orçamento-base e agrupamentos, com data e responsável. Uma obra só fecha financeiramente se estiver `COMPLETED`, não possuir saldo pendente e não possuir gasto ativo sem comprovante. Reabertura cria um evento de auditoria e preserva fechamentos anteriores.

## API e permissões

ADMIN e SALES administram orçamento e vínculo comercial. ADMIN e FINANCE registram ou estornam pagamentos e criam/reabrem o fechamento. ADMIN, SALES e FINANCE podem cadastrar gastos. Todas as consultas e referências são limitadas à organização da obra.

As rotas novas ficam sob `/works/:id`: `POST /costs/:costId/payments`, `DELETE /costs/:costId/payments/:paymentId`, `POST /budget/revisions`, `GET /closing-check`, `POST /financial-closures`, `GET /financial-closures` e `POST /link-sale`. O endpoint atual de pagamento integral permanece compatível e passa a criar um pagamento pelo saldo restante.

## Interface

O formulário de gasto calcula o total a partir de quantidade e valor unitário quando ambos forem informados, aceita fornecedor, competência e comprovante novo ou existente. Cada gasto mostra total, pago, saldo e histórico de pagamentos. O orçamento mostra a linha de base e as versões. A área de conclusão mostra a lista de conferência e o botão de fechamento somente quando os bloqueios estiverem resolvidos. O relatório usa o fechamento mais recente quando existir e identifica sua data.

## Regras e erros

Valores são inteiros em centavos; quantidade admite até três casas decimais e deve ser positiva. A soma de pagamentos não pode ultrapassar o gasto. Chaves idempotentes evitam duplicidade. Datas inválidas, referências externas à obra, venda de outra organização, venda sem aceite e venda já vinculada retornam erro de validação ou conflito. O upload que falhar não cria o gasto.

## Verificação

Testes de integração cobrem pagamentos parciais, caixa, estorno, isolamento por organização, versões de orçamento, bloqueios e snapshot do fechamento e vínculo comercial. Testes de frontend cobrem cálculos e serialização. A jornada E2E cobre cadastrar gasto detalhado, pagar em duas partes e fechar a obra.

## Fora do escopo

Cadastro mestre de fornecedores, contas a pagar recorrentes, aprovação multinível, OCR de nota fiscal, integração bancária e alteração de uma fotografia de fechamento.
