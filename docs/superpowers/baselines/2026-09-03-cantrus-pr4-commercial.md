# Cantrus Fase 1 PR4 — Baseline do Núcleo Comercial

**Data:** 2026-09-03
**Escopo:** invariantes de clientes, produtos, kits e orçamentos básicos.

## Resultado

| Área | Resultado | Evidência |
|---|---|---|
| CRUD comercial | aprovado | 4 suítes / 95 testes focados |
| Servidor | aprovado | 22 suítes / 275 testes; build TypeScript aprovado |
| Cliente | aprovado | 6 arquivos / 43 testes; lint e build aprovados |
| Banco | aprovado | schema up to date; nenhuma migration nova |
| E2E | aprovado | 15/15 specs em banco limpo; 19 migrations aplicadas |

## Controles verificados

- Arquivados não aparecem em listas nem podem ser editados.
- Duplicidade de identificador fiscal na criação e edição usa `409 DUPLICATE_TAX_ID`.
- Nomes somente com espaços falham validação.
- Desconto acima do valor calculado não cria orçamento e não gera total negativo.
- Orçamentos com decisão final não aceitam nova versão, nome ou cláusulas alterados.
- Cópia de orçamento mantém nome, itens e condições sem compartilhar a identidade da entidade original.

## Próximo gate

PR5: orçamento profissional, link público, aceite/recusa, estados e PDF.
