# Cantrus Professional Quote Implementation Plan

> For agentic workers: REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

Goal: Entregar orçamento profissional com versão pública congelada, visualização rastreada, aceite/recusa idempotentes, expiração/cancelamento e PDF responsivo.

Architecture: O backend adicionará QuotePublicLink para ligar um token hash a uma versão exata e QuoteDecision para o histórico de decisões. Serviços públicos usarão transações condicionais e rate limits; o frontend exibirá o snapshot público e reutilizará o gerador jsPDF por meio de um adaptador de dados.

Tech Stack: Node.js, Express 5, TypeScript, Prisma 6, PostgreSQL, Jest/Supertest, React, TanStack Router, Vitest, jsPDF, Playwright e impeccable.

Spec: docs/superpowers/specs/2026-09-03-cantrus-professional-quote-design.md

## Global Constraints

- O servidor é a autoridade para organização, estado, validade, versão e decisão.
- O link público nunca exige login e nunca retorna organizationId, token puro, IP ou user-agent.
- PENDING_REVIEW é rascunho; SENT/VIEWED são estados públicos; CLIENT_ACCEPTED é aceite do cliente; ACCEPTED continua a conversão interna.
- Toda ação pública crítica deve ser segura contra repetição e concorrência.
- Tokens novos são aleatórios e só o hash SHA-256 é persistido no registro histórico.
- Toda mudança de banco inclui migration revisada e deve passar em banco limpo.
- A página pública deve manter alto contraste, teclado, loading, erro, sucesso, expirado, cancelado e comportamento móvel.
- Não tocar nos artefatos de usuário existentes no checkout principal.

### Task 1: Baseline e testes RED do contrato público

Files:
- Modify: server/src/features/quotes/quotes.routes.test.ts
- Create: server/src/features/public/public.service.test.ts
- Create: client/src/pages/public/PublicQuotePage.test.tsx

Interfaces:
- Consumes: endpoints atuais de share, leitura pública e aceite.
- Produces: testes que definem os estados, decisões e erros usados nas tarefas seguintes.

- [x] Step 1: Verify the inherited baseline

    powershell
    Set-Location 'C:\freela\constru-manager\.worktrees\codex\cantrus-pr5-professional-quote'
    git status --short
    npm test --prefix server -- --runInBand
    npm test --prefix client -- --run

Expected: worktree limpo e PR4 verde. Se Prisma ou dependências estiverem ausentes, executar npm ci em server, client e na raiz, depois npm run prisma:generate --prefix server.

- [x] Step 2: Write failing route tests

Adicionar fixtures isoladas e assertar que share retorna versionId e persiste SENT; GET retorna a versão enviada e muda SENT para VIEWED; POST reject persiste motivo e REJECTED; orçamento expirado/cancelado retorna 409; repetir a mesma decisão é idempotente; decisão oposta retorna 409 DECISION_ALREADY_RECORDED; nova versão invalida o link anterior.

- [x] Step 3: Write failing pure-helper tests

Em public.service.test.ts, importar os futuros hashPublicToken, createPublicToken, isQuoteExpired e normalizeRejectionReason e assertar SHA-256 determinístico, token não vazio derivado de 32 bytes, expiração antes de now, blank normalizado para undefined e rejeição de valor não string ou com mais de 1000 caracteres.

- [x] Step 4: Run the focused tests and confirm RED

    powershell
    npm test --prefix server -- --runInBand src/features/public/public.service.test.ts src/features/quotes/quotes.routes.test.ts

Expected: falhas causadas por helpers, modelos, rota e comportamento ausentes, não por erro de sintaxe ou fixture.

- [x] Step 5: Commit the RED contract

    powershell
    git add server/src/features/public/public.service.test.ts server/src/features/quotes/quotes.routes.test.ts client/src/pages/public/PublicQuotePage.test.tsx
    git commit -m "test(quote): define professional public approval contract"

### Task 2: Persist public links and decisions

Files:
- Modify: server/src/prisma/schema.prisma
- Create: server/src/prisma/migrations/20260903130545_add_quote_public_lifecycle/migration.sql
- Modify: server/src/features/quotes/quotes.types.ts
- Modify: client/src/features/quotes/types.ts

Interfaces:
- Consumes: RED tests from Task 1.
- Produces: QuotePublicLink, QuoteDecision, QuoteDecisionType, and QuoteStatus values SENT, VIEWED, CANCELLED.

- [x] Step 1: Add the schema contract

Adicionar QuoteDecisionType com ACCEPTED e REJECTED e estes campos: QuotePublicLink.id, quoteId, versionId, tokenHash unique, sentAt, firstViewedAt, lastViewedAt, revokedAt, createdAt; QuoteDecision.id, quoteId, versionId, decision, reason, source, decidedAt, ipAddress, userAgent, createdAt. Adicionar unique quoteId/versionId em decisões, índices por orçamento/revogação e orçamento/data, relações nomeadas PublicVersion e DecisionVersion. Manter Quote.publicToken legado.

- [x] Step 2: Generate and inspect the migration

    powershell
    $env:NODE_TLS_REJECT_UNAUTHORIZED='0'
    npm run prisma:generate --prefix server
    npx prisma migrate dev --name add_quote_public_lifecycle --schema server/src/prisma/schema.prisma --create-only

Inspecionar que o SQL altera QuoteStatus, cria as duas tabelas e índices, preserva registros existentes e não remove tokens públicos. Aplicar a migration somente após a revisão.

- [x] Step 3: Extend server/client types

Adicionar SENT, VIEWED e CANCELLED às uniões de status e definir PublicDecision, RejectQuotePayload, PublicDecisionResponse e campos seguros de QuoteDecision. Não adicionar IP/user-agent às interfaces enviadas ao cliente.

- [x] Step 4: Apply and compile the migration

    powershell
    npx prisma migrate dev --schema server/src/prisma/schema.prisma
    npm run prisma:generate --prefix server
    npm run build --prefix server

Expected: migration aplicada no banco local e cliente Prisma compilando antes da implementação dos serviços.

- [x] Step 5: Commit persistence

    powershell
    git add server/src/prisma/schema.prisma server/src/prisma/migrations server/src/features/quotes/quotes.types.ts client/src/features/quotes/types.ts
    git commit -m "feat(quote): persist public links and decisions"

### Task 3: Implement secure public lifecycle

Files:
- Modify: server/src/features/public/public.service.ts
- Modify: server/src/features/public/public.controller.ts
- Modify: server/src/features/public/public.routes.ts
- Modify: server/src/features/quotes/quotes.service.ts
- Modify: server/src/features/quotes/quotes.controller.ts

Interfaces:
- Consumes: contrato Prisma da Task 2.
- Produces: getPublicQuote, clientAcceptQuote, clientRejectQuote, shareQuote e erros de domínio documentados.

- [x] Step 1: Implement and test pure helpers

Exportar hashPublicToken(token: string): string, createPublicToken(): string, isQuoteExpired(validUntil: Date | null, now?: Date): boolean e normalizeRejectionReason(reason?: unknown): { reason?: string } | { error: 'INVALID_REJECTION_REASON' }. Usar SHA-256, crypto.randomBytes(32).toString('base64url'), comparação estrita de datas e texto trimado com máximo de 1000 caracteres.

- [x] Step 2: Resolve hashed links without leaking tokens

Implementar resolver privado que rejeita token vazio/excessivo, calcula hash, seleciona apenas orçamento ativo e link não revogado, e seleciona explicitamente os campos públicos. Para Quote.publicToken legado sem link, criar lazy um link hash ligado à versão ativa em transação. Nunca logar ou retornar token puro em GET público.

- [x] Step 3: Make sharing idempotent and version-specific

Carregar versão ativa com escopo da organização. Retornar token corrente e versionId quando o link não revogado já aponta para a versão ativa e o status é SENT/VIEWED. Rejeitar ACCEPTED, CLIENT_ACCEPTED, CANCELLED e EXPIRED; revogar links anteriores, criar token/hash para a versão ativa, persistir publicToken, definir SENT e retornar { publicToken, versionId } na mesma transação.

- [x] Step 4: Track views and expiry

No GET, atualizar firstViewedAt apenas quando nulo e lastViewedAt em toda leitura válida. Mudar SENT para VIEWED condicionalmente. Se a validade passou antes de uma decisão, definir EXPIRED em orçamentos elegíveis e retornar documento seguro sem controles de decisão. Usar a versão do link como a propriedade de resposta activeVersion existente.

- [x] Step 5: Add atomic accept/reject

clientAcceptQuote(token, metadata) e clientRejectQuote(token, reason, metadata) devem usar transação com update condicional de status/validade, criar uma QuoteDecision por quoteId/versionId e atualizar status. Repetição da mesma decisão retorna sucesso sem segunda linha; decisão oposta retorna DECISION_ALREADY_RECORDED. Passar req.ip e user-agent apenas para persistência, nunca para resposta/log.

- [x] Step 6: Add controllers and rate limits

Adicionar handleClientRejectQuote, interpretar { reason?: string } e mapear erros para 400/404/409. Adicionar express-rate-limit às rotas públicas: GET 60 por 15 minutos/IP, POST de decisão 10 por 15 minutos/IP, JSON 429 RATE_LIMITED, headers padrão ativos e headers legados desativados.

- [x] Step 7: Run focused server tests GREEN

    powershell
    npm test --prefix server -- --runInBand src/features/public/public.service.test.ts src/features/quotes/quotes.routes.test.ts

Expected: testes de lifecycle passam, incluindo snapshot da mesma versão, view tracking, expiração/cancelamento e idempotência.

- [x] Step 8: Commit the server lifecycle

    powershell
    git add server/src/features/public server/src/features/quotes server/src/prisma
    git commit -m "feat(quote): add secure public approval lifecycle"

### Task 4: Integrate revisions, cancellation and authenticated history

Files:
- Modify: server/src/features/quotes/quotes.service.ts
- Modify: server/src/features/quotes/quotes.types.ts
- Modify: client/src/features/quotes/types.ts
- Modify: client/src/features/quotes/statusLabels.ts
- Modify: client/src/features/quotes/QuoteDetailPage.tsx
- Test: server/src/features/quotes/quotes.routes.test.ts

Interfaces:
- Consumes: helpers de link público da Task 3.
- Produces: invalidação de revisão, cancelamento, histórico de decisão e vocabulário de status para usuários autenticados.

- [x] Step 1: Add RED tests for revision and cancellation

Assertar que criar versão revoga o token antigo, mantém a QuoteVersion antiga intacta e define PENDING_REVIEW; assertar que PATCH /quotes/:id/status com CANCELLED mantém o link somente para consulta e que aceite público retorna 409.

- [x] Step 2: Invalidate links in the same version transaction

Nas branches de seções e legacy de addVersion, revogar todos os QuotePublicLink sem revokedAt, limpar publicToken e definir PENDING_REVIEW na transação que cria a nova versão. Preservar a imutabilidade de decisões finais da PR4.

- [x] Step 3: Add cancellation to status handling

Permitir apenas os status administrativos documentados mais CANCELLED. Ao cancelar, manter o link corrente legível para exibir o encerramento, mas bloquear decisões públicas. Retornar QUOTE_IMMUTABLE para decisões finais e preservar escopo por tenant.

- [x] Step 4: Include safe decision history

Adicionar decisions a quoteDetailInclude com id, versionId, decision, reason, source e decidedAt, ordenado do mais novo para o mais antigo. Nunca selecionar IP/user-agent para o frontend. Adicionar labels/cores para SENT, VIEWED e CANCELLED e mostrar metadados da decisão mais recente em QuoteDetailPage.

- [x] Step 5: Run focused tests and commit

    powershell
    npm test --prefix server -- --runInBand src/features/quotes/quotes.routes.test.ts
    npm test --prefix client -- --run
    git add server/src/features/quotes client/src/features/quotes
    git commit -m "feat(quote): preserve public snapshot history"

### Task 5: Rework the public approval page with impeccable

Files:
- Modify: client/src/pages/public/PublicQuotePage.tsx
- Modify: client/src/lib/publicApi.ts
- Modify: client/src/features/quotes/types.ts
- Test: client/src/pages/public/PublicQuotePage.test.tsx

Interfaces:
- Consumes: snapshot público e resposta de decisão das Tasks 3–4.
- Produces: documento público acessível com ações de aceitar, recusar e PDF.

- [x] Step 1: Audit the existing layout with impeccable

    powershell
    $env:IMPECCABLE_CONTEXT_DIR='C:\freela\constru-manager'
    npx impeccable detect --json client/src/pages/public/PublicQuotePage.tsx client/src/features/quotes/QuotePDF.ts

Aplicar o registro Cantrus carregado: superfície clara restrained, neutros tingidos, alto contraste, valores primeiro, sem gradientes decorativos, adaptação estrutural mobile, foco/disabled/loading/error claros e prosa legível. Se o CLI não acessar o alvo, registrar a limitação e executar a mesma lista manualmente.

- [x] Step 2: Write RED contract/helper tests

Cobrir helpers de apresentação, mensagens de erro e adaptador em testes puros; cobrir loading, not found, SENT/VIEWED, CLIENT_ACCEPTED, REJECTED, EXPIRED, CANCELLED, formulário de recusa, motivo trimado, rate limit, botões durante envio e PDF no E2E. A borda de rede permanece isolada nos testes de rota.

- [x] Step 3: Implement interaction and layout

Usar headings semânticos e captions de tabela; adicionar feedback aria-live; foco visível por teclado; botões de decisão full-width em telas estreitas; manter hierarquia de masthead, identidade, validade/status, seções, totais, cláusulas, decisão e rodapé. Adicionar textarea com maxLength 1000, confirmação, loading, publicApi.post('/public/quotes/:token/reject', { reason }) e mensagens em português para os erros. Não renderizar IDs internos ou token puro.

- [x] Step 4: Run GREEN tests, lint and commit

    powershell
    npm test --prefix client -- --run client/src/pages/public/PublicQuotePage.test.tsx
    npm run lint --prefix client
    git add client/src/pages/public client/src/lib/publicApi.ts client/src/features/quotes/types.ts
    git commit -m "feat(quote): complete public approval experience"

### Task 6: Generate PDFs from authenticated and public snapshots

Files:
- Create: client/src/features/quotes/pdfTypes.ts
- Modify: client/src/features/quotes/QuotePDF.ts
- Modify: client/src/pages/public/PublicQuotePage.tsx
- Modify: client/src/features/quotes/QuoteDetailPage.tsx
- Test: client/src/features/quotes/pdfTypes.test.ts

Interfaces:
- Consumes: shapes Quote autenticado e snapshot público.
- Produces: toQuotePdfInput(...) e generateQuotePDF(input: QuotePdfInput): Promise<void>.

- [x] Step 1: Write and run adapter RED test

Assertar que fixture público mapeia sua versão, cláusulas e organização para QuotePdfInput sem exigir sale e sem carregar publicToken. Rodar npm test --prefix client -- --run client/src/features/quotes/pdfTypes.test.ts e confirmar falha porque adapter está ausente.

- [x] Step 2: Extract shared input and preserve document content

Mover somente conversão de shape para fora de QuotePDF.ts. Preservar BRL, fallback de logo, seções, mão de obra, desconto, total, condições e cláusulas. Antes de cada linha/parágrafo/assinatura, checar altura, criar página quando necessário e evitar token/identificadores internos.

- [x] Step 3: Connect both download actions

Páginas autenticada e pública chamam o mesmo gerador. Adicionar loading/disabled para impedir downloads duplicados e erro acessível se imagem/PDF falhar.

- [x] Step 4: Run GREEN tests/build and commit

    powershell
    npm test --prefix client -- --run client/src/features/quotes/QuotePDF.test.ts
    npm run lint --prefix client
    npm run build --prefix client
    git add client/src/features/quotes client/src/pages/public/PublicQuotePage.tsx
    git commit -m "feat(quote): generate PDFs from public snapshots"

### Task 7: E2E, full verification and documentation

Files:
- Modify: o spec E2E de quotes existente em e2e/
- Create: docs/superpowers/baselines/2026-09-03-cantrus-pr5-professional-quote.md
- Create: C:\freela\contenta-ui\contenta\wiki\Cantrus Fase 1 PR5 Orçamento Profissional 2026-09.md
- Modify: C:\freela\contenta-ui\contenta\wiki\index.md
- Modify: C:\freela\contenta-ui\contenta\log.md

Interfaces:
- Consumes: comportamento das Tasks 1–6.
- Produces: evidência reproduzível e branch PR5 limpa para revisão.

- [ ] Step 1: Add E2E scenarios

Com um orçamento novo por cenário, cobrir view pública mobile, versão exata, download PDF, aceite, aceite repetido, recusa com motivo, expiração, cancelamento, token inválido, rate limit e invalidação do link após nova versão.

- [ ] Step 2: Run the full matrix on a clean database

    powershell
    git diff --check
    npm test --prefix server -- --runInBand
    npm run build --prefix server
    npm test --prefix client -- --run
    npm run lint --prefix client
    npm run build --prefix client
    npx prisma migrate status --schema server/src/prisma/schema.prisma
    npx playwright test --config e2e/playwright.config.ts --reporter=line

Usar o compose PostgreSQL limpo existente para E2E, desmontá-lo ao final e registrar contagens exatas e warnings não bloqueantes.

- [ ] Step 3: Update baseline and wiki

Registrar migration, transições, arquivos, testes, resultado da auditoria impeccable e riscos restantes no baseline e na wiki. Criar links para PR4, PR3, PRD e roadmap, atualizar wiki/index.md e nunca modificar contenta/raw/.

- [ ] Step 4: Final verification before handoff

Inspecionar git status, git diff --stat codex/cantrus-pr4-commercial...HEAD e git diff --check; repetir comandos afetados pela última edição e usar superpowers:verification-before-completion. Relatar apenas evidência, sem merge/push/deploy antes de a branch e sua cadeia passarem.
