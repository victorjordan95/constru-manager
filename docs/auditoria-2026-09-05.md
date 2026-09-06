# Auditoria do Cantrus — 05/09/2026

## Resultado e limites

Foram corrigidos seis problemas funcionais/de acesso e atualizadas dependências vulneráveis compatíveis. A apresentação de estratégia está em [mercado-cantrus.html](mercado-cantrus.html), com 12 slides, fontes, backlog, roteiro de lançamento e metas propostas.

A revisão cobriu o mapa do repositório, os módulos de negócio, contratos de entrada, autenticação, autorização, persistência, dependências, CI e testes. Isso não equivale a certificação de todas as linhas nem a afirmar ausência de outros bugs. A validação completa de integração e E2E ficou bloqueada por infraestrutura local. Não houve deploy, alteração de dados de produção, commit ou push.

Alterações anteriores em `.claude/settings.local.json`, `.gitignore`, `client/.gitignore`, `.impeccable/`, `PRODUCT.md` e `changelog.html` foram preservadas.

## Correções aplicadas

| Prioridade | Problema reproduzido | Correção | Evidência |
|---|---|---|---|
| P1 | Dados da empresa anterior permaneciam no React Query após expiração/limpeza de sessão ou troca direta de conta. O logout do layout já limpava o cache, mas outros caminhos não. | Limpeza central em `authStore.clearAuth` e ao mudar usuário, organização ou papel; refresh normal mantém cache. | Novos testes de isolamento falharam antes e passaram depois. |
| P1 | SALES e FINANCE podiam obter sessão do portal Stripe, que permite gerenciar a assinatura da empresa. | `authorize('ADMIN')` em `/billing/portal`; UI orienta outros papéis a procurar o administrador. | Requests com JWT válido retornavam 200; agora 403. ADMIN continua 200, com Stripe simulado. |
| P2 | Parcelas mensais com início em 31/01 pulavam fevereiro: 03/03/2026 ou 02/03/2028. | Limitar ao último dia do mês alvo, mantendo o dia original nos meses seguintes e usando UTC. | Testes de fevereiro comum e bissexto, março e divisão de centavos. |
| P2 | Parcela vencendo hoje era marcada vencida durante o próprio dia; a consulta de próximas parcelas excluía vencimentos de hoje após meia-noite. | Comparação por dia UTC, coerente com o calendário de Obras; início de hoje na janela de próximas parcelas. | Testes de hoje, amanhã, parcela quitada e limites da consulta. |
| P2 | Renomear uma etapa concluída substituía `completedAt` pelo instante da edição. | Preservar o instante enquanto continua concluída; reabertura limpa a data como antes. | Teste do serviço falhou com data atual e passou com a data histórica. Também adicionada regressão de integração, ainda bloqueada pelo banco. |
| P2 | CTA de contato levava ao WhatsApp fictício `5500000000000`. | Variável opcional `VITE_CONTACT_WHATSAPP`; botão somente com número brasileiro plausível. Cadastro permanece disponível sem número. | Leitura do código e build/lint. Número comercial solicitado; nenhum número foi inventado. |

Arquivos principais: `client/src/stores/authStore.ts`, `client/src/lib/installments.ts`, `client/src/pages/SubscriptionRequiredPage.tsx`, `client/src/pages/LandingPage.tsx`, `server/src/features/billing/billing.routes.ts`, `server/src/features/finance/finance.service.ts`, `server/src/features/works/works.service.ts`.

A regra de vencimento preserva a convenção UTC existente. Suportar fusos por empresa exige uma decisão transversal futura; não foi introduzida uma conversão parcial para Brasília.

## Dependências

| Área | Antes | Depois | Alteração |
|---|---|---|---|
| Client | 5 alertas: 3 altos, 2 moderados | 0 | fast-uri 3.1.6, fflate 0.8.3, nanoid 3.3.18, @humanfs/node 0.16.8 e dependências associadas |
| Server | 8 alertas: 3 altos, 5 moderados | 3 altos | override de qs para 6.16.0 |

Os três alertas restantes pertencem à mesma cadeia `prisma → @prisma/config → deepmerge-ts`, não a três falhas independentes reproduzidas. O [advisory GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) descreve estouro de pilha ao mesclar grafos recursivos e indica correção em 8.0.0. O advisory esclarece que JSON simples não produz sozinho essa condição. Não foi localizada uma exposição direta desse método a entradas HTTP no código do produto; isso não elimina o alerta de dependência.

O npm sugere downgrade do Prisma para 6.12.0 como correção automática incompatível. Não foi executado `audit fix --force`. Próxima ação: validar atualização suportada do Prisma ou override de deepmerge-ts 8 com geração, migrations e suíte PostgreSQL antes de integrar. Resultados brutos em `docs/audit-evidence/`.

## Matriz de análise

| Área | Cobertura desta revisão | Limites/próxima verificação |
|---|---|---|
| Arquitetura e configuração | README, guia, PRODUCT, manifests, Prisma, app Express, Vite e CI | Configuração efetiva de produção não auditada |
| Autenticação e sessões | Middleware, emissão/refresh, guards, store, cache e permissões de rotas | Concorrência entre abas e cookies em navegadores reais ainda requer E2E |
| Clientes, produtos, kits e cláusulas | Escopo de empresa, CRUD, preços e validações; testes unitários existentes | Integridade concorrente depende dos testes com banco |
| Orçamentos e aceite público | Versionamento, snapshots, expiração, decisão, locks, parcelas e estoque | Aceite concorrente e exclusão física com arquivos reais precisam de banco/storage de homologação |
| Financeiro e despesas | Ledger, pagamentos, idempotência, projeções, vencimentos, filtros e calendário | DRE e geração de recorrências precisam de cenário completo com banco; não tratá-las como validadas por build |
| Obras, etapas e evidências | Responsáveis, datas, conclusão, arquivos privados, uploads e diário | Cloudinary real e limpeza de assets não exercitados |
| Assinaturas | Cadastro, portal e leitura dos handlers de webhook | Reentrega e ordem de eventos Stripe precisam de teste de contrato com ambiente de teste |
| Interface e aquisição | Store, rotas, hooks, landing e navegação para assinatura | Auditoria visual de todas as telas autenticadas não executada |
| Operação | Workflows CI/backup, scripts de setup/E2E e auditoria npm | Backup foi lido; restauração real não foi executada |

## Verificação executada

- Frontend: **12 arquivos, 63 testes passando**. Lint e build passando após correções de lógica e dependências.
- Backend: execução selecionada de **19 suítes: 17 passaram (74 testes), 2 falharam por falta de PostgreSQL**. As duas são `migration-safety` e `database-rate-limit-store`; foram mantidas como falhas, não convertidas em skips.
- Build TypeScript do backend: passou. `prisma validate`: passou. Typecheck de E2E: passou.
- Suíte completa do backend: tentada, com falhas de conexão a `localhost:5433`. Não há resultado integral verde nesta sessão.
- E2E funcional: bloqueado pelo mesmo ambiente; nenhuma alegação de aprovação das jornadas completas.
- Apresentação: **12 slides** verificados a 1440 px e 390 px, sem overflow horizontal de página, com navegação, filtro, cálculo de margem e visibilidade de todos os slides na impressão. Capturas desktop/mobile revisadas.
- `git diff --check`: sem erros de whitespace; Git emite avisos locais de normalização LF/CRLF.

O Docker Desktop foi iniciado, mas falhou em `initializing Inference manager`, com erro ao acessar o socket `dockerInference`. Não foi feito reset de fábrica nem mudança global para contornar o problema. O banco de produção não foi usado como substituto.

Avisos existentes: bundle principal do cliente acima de 500 kB; compatibilidade futura do carregamento nativo da configuração Vite; configuração Prisma em package.json depreciada. dockerNão são falhas atuais de build.

## Reproduzir

```powershell
# No diretório client
npm ci
npm run test
npm run lint
npm run build

# No diretório server, com PostgreSQL de teste isolado configurado
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build
npm test -- --runInBand

# Na raiz, com Docker operacional
npx tsc -p e2e/tsconfig.json --noEmit
npm run e2e
node docs/check-presentation.cjs
```

Seguir `docs/GUIA_DE_USO.md` para apontar explicitamente migrations ao banco de teste na porta 5433. Não executar os comandos de banco com credenciais de produção.

## Decisão de mercado

Recomendação: pequenas empresas de reformas como nicho inicial; margem por obra, aditivos aprovados e registro móvel como prioridades. Orçamento, portal, diário, compras e IA já aparecem na oferta de concorrentes. Diferenciar pela clareza e confiabilidade da jornada precisa ser provado em pilotos, não presumido.

A apresentação distingue oferta anunciada, relatos individuais, limitações históricas já respondidas e hipóteses próprias. Não foram realizadas entrevistas, medição de market share, comparação prática de contas pagas ou coleta confiável de preços comparáveis. O roteiro e as metas são propostas para validação.
