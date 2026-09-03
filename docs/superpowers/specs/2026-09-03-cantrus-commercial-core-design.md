# Cantrus PR4 — Núcleo Comercial e Orçamentos Básicos

**Data:** 2026-09-03  
**Escopo:** Épicos 1.4 e 1.5 da Fase 1 do PRD, sobre PR3 verificada.  
**Branch:** `codex/cantrus-pr4-commercial`

## Objetivo

Fechar os critérios de aceite de clientes, produtos/serviços, kits e orçamento básico com invariantes de arquivamento, validação consistente e valores financeiros não ambíguos. O fluxo existente será preservado; a PR4 corrige as brechas encontradas no diagnóstico e aumenta a matriz de contratos.

## Decisões

- Arquivar é soft delete: registros `isActive=false` não aparecem em listas, não podem ser editados e não podem ser arquivados novamente como se fossem ativos.
- Duplicidade de `taxId` retorna `409 DUPLICATE_TAX_ID` tanto na criação quanto na edição.
- Nomes textuais são normalizados com `trim` e não aceitam vazio ou apenas espaços.
- Desconto não pode superar a base financeira do orçamento; a API retorna `400 INVALID_DISCOUNT` e nunca persiste total negativo.
- Duplicar orçamento mantém o nome original, itens, seções, condições e cláusulas; a nova entidade continua em rascunho/estado inicial e recebe novo número.
- Orçamento com decisão final (`ACCEPTED` ou `CLIENT_ACCEPTED`) não recebe nova versão nem edição de nome/cláusulas pelo fluxo comercial.
- API continua autoridade final; a proteção de navegação da PR3 permanece separada.
- Não haverá migration nesta PR4. A Fase 2 continuará tratando PDF, envio/visualização e estados públicos em um design próprio.

## Componentes afetados

- `server/src/features/clients`: schemas, update e contrato de duplicidade.
- `server/src/features/products`: schemas e update de arquivados.
- `server/src/features/kits`: normalização do nome e contrato de arquivamento.
- `server/src/features/quotes`: validação financeira, imutabilidade de decisões finais e cópia do nome.
- Testes de serviço/rotas comerciais; nenhum novo layout será introduzido nesta PR.

## Verificação de saída

- Testes RED antes de cada alteração de comportamento.
- Suíte completa do servidor, build, cliente e E2E da base já autenticada.
- `git diff --check` sem erro e sem migration pendente.

## Fora do escopo

PDF profissional, link/visualização pública, recebimentos avançados, Stripe, obras, diário, uploads e telas novas. Esses itens seguem no roadmap do PRD e serão tratados em PRs posteriores.

## Implementação e evidências — 2026-09-03

- Clientes, produtos e kits agora recusam nomes vazios após `trim`, não editam registros arquivados e preservam o soft delete.
- Atualização de cliente traduz duplicidade de `taxId` para `409 DUPLICATE_TAX_ID`, igualando o contrato de criação.
- Orçamentos recusam desconto acima da base com `400 INVALID_DISCOUNT`, impedindo total negativo; decisões finais protegem versão, nome e cláusulas.
- Duplicação de orçamento preserva o nome e continua criando entidade/número independentes.

### Verificação executada

| Área | Comando | Resultado |
|---|---|---|
| Comercial focado | Jest clients/products/kits/quotes | 4 suítes / 95 testes aprovados |
| Servidor | `npm test --prefix server -- --runInBand` | 22 suítes / 275 testes aprovados |
| Servidor | `npm run build --prefix server` | aprovado |
| Banco | `npx prisma migrate status` | schema up to date; sem migration nova |
| Cliente | `npm test --prefix client -- --run` | 6 arquivos / 43 testes aprovados |
| Cliente | `npm run lint --prefix client` e `npm run build --prefix client` | ambos aprovados |
| E2E | `npm run e2e -- --reporter=line` em container limpo | 15/15 aprovados; 19 migrations, seed e teardown concluíram |

**Status:** PR4 implementada e verificada localmente. Próximo gate: iniciar PR5 para orçamento profissional, aprovação pública e PDF.
