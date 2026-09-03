# Cantrus Fase 1 PR5 — Baseline do Orçamento Profissional

**Data:** 2026-09-03  
**Escopo:** versão pública congelada, visualização, aceite/recusa, expiração, cancelamento, histórico e PDF.

## Resultado

| Área | Resultado | Evidência |
|---|---|---|
| Lifecycle público focado | aprovado | 3 suítes / 67 testes |
| Servidor | aprovado | 23 suítes / 287 testes; build TypeScript aprovado |
| Cliente | aprovado | 8 arquivos / 53 testes; lint e build Vite aprovados |
| Banco | aprovado | migration `20260903130545_add_quote_public_lifecycle`; 20 migrations aplicadas em banco limpo |
| E2E | aprovado | 20/20 testes, incluindo 6 cenários de orçamento; setup, seed, servidor e teardown concluídos |
| Impeccable | aprovado | `npx impeccable detect --json` não identificou anti-patterns nos dois arquivos auditados; checklist visual Cantrus aplicado |

## Controles verificados

- Links públicos persistem somente `tokenHash`, apontam para uma `QuoteVersion` exata e não retornam token puro, `organizationId`, IP ou user-agent.
- O GET público registra `firstViewedAt`/`lastViewedAt`, converte `SENT` em `VIEWED` e mantém o snapshot da versão compartilhada.
- Nova versão revoga o link anterior, preserva a versão antiga e volta o orçamento para `PENDING_REVIEW`.
- Aceite e recusa usam transação condicional, gravam decisão com data/metadados, impedem decisão oposta e são idempotentes quando repetidos.
- Expiração e cancelamento deixam o documento disponível somente para consulta; aceite e recusa são bloqueados.
- Rate limits independentes foram exercitados: 60 leituras/15 minutos/IP e 10 decisões/15 minutos/IP, com `429 RATE_LIMITED`.
- A página pública tem masthead/identidade, valores e cláusulas, estados de loading/erro/sucesso/fechamento, confirmação de aceite, recusa opcional, foco visível, headings/caption semânticos e layout móvel sem overflow.
- O PDF usa o mesmo gerador para o snapshot autenticado e público, com adaptação de shape, fallback de logo e paginação para conteúdo longo; o download público foi verificado no E2E.

## Verificação reproduzível

```powershell
$env:DATABASE_URL='postgresql://postgres:postgres@localhost:5433/constru_manager_test'
npm test --prefix server -- --runInBand
npm run build --prefix server
npm test --prefix client -- --run
npm run lint --prefix client
npm run build --prefix client
npm run e2e
```

O primeiro ensaio completo do servidor encontrou indisponibilidade transitória do PostgreSQL durante o teste concorrente de reset; após a recuperação da base, o teste isolado passou 12/12 e a matriz completa passou 23/23 suítes e 287/287 testes.

## Avisos não bloqueadores

- Vite sinaliza a futura mudança para `configLoader: 'native'` por uso de `__dirname` e import JSON sem atributos em `vite.config.ts`.
- Prisma sinaliza a propriedade legada `package.json#prisma`, que deverá migrar para `prisma.config.ts` no ciclo de dependências.
- Node informa que `NO_COLOR` é ignorado quando `FORCE_COLOR` está definido durante o E2E.
- Vulnerabilidades já existentes reportadas por `npm ci` permanecem fora do escopo deste PR; acompanhar em [[Constru Manager Dependency Audit 2026-08]].

## Próximo gate

PR5 está implementada e verificada localmente. O próximo ciclo deve integrar a aprovação comercial ao escopo da Fase 3 — venda, recebimentos, despesas e reconciliação financeira — preservando [[Cantrus Fase 1 PR4 Núcleo Comercial 2026-09]], [[Cantrus Fase 1 PR3 Autenticação Sessões Permissões 2026-09]] e [[Cantrus Fase 1 PR2 Segurança Multiempresa 2026-09]].
