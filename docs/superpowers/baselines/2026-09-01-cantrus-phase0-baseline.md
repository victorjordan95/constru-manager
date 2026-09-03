# Cantrus Fase 0 — Baseline Técnico

**Data da execução:** 2026-09-02
**Escopo:** setup, qualidade e verificação; sem mudança de domínio.

**Retomada:** 2026-09-02 — Docker Desktop disponível; PostgreSQL de teste executado em `localhost:5433`.

## Resultados atuais

| Área | Comando | Resultado | Evidência |
|---|---|---|---|
| Cliente | `npm run test` | 26 testes aprovados | Vitest, 5 arquivos |
| Cliente | `npm run lint` | aprovado | código de saída 0 |
| Cliente | `npm run build` | aprovado | Vite concluiu; aviso informativo `configLoader: 'native'` |
| Servidor | `npx prisma generate` | aprovado após workaround local temporário de certificado | Prisma Client v6.19.3 gerado |
| Servidor | `npx prisma validate` | aprovado com `DATABASE_URL` explícita | schema Prisma válido |
| Servidor | `npm run build` | aprovado | `tsc` concluiu após geração do Prisma Client |
| Servidor | `npm test -- --runInBand` | aprovado | 20 suites e 220 testes passaram com PostgreSQL em `localhost:5433` |
| Servidor | testes de contrato/auth | aprovado | 15 testes após setup determinístico |
| E2E | `npx tsc -p e2e/tsconfig.json --noEmit` | aprovado | TypeScript E2E |
| E2E | `npm run e2e -- --reporter=line` | aprovado | 15 testes passaram; Compose, migrations, seed e servidor concluíram |
| CI | validação estática do workflow | aprovado | jobs `client`, `server` e `e2e` presentes |

## Atualização PR2 — Segurança multiempresa (2026-09-03)

| Área | Comando | Resultado | Evidência |
|---|---|---|---|
| Servidor | `npm run build` | aprovado | TypeScript compilou com escopo de organização nas mutações |
| Servidor | `npm test -- --runInBand` | aprovado | 22 suítes e 253 testes passaram com PostgreSQL limpo em `localhost:5433` |
| Segurança | testes focados | aprovado | matriz multi-tenant 24 testes; escopo de serviços 6 testes; auth middleware 6 testes |
| Cliente | `npm run lint` | aprovado | código de saída 0 |
| Cliente | `npm run test` | aprovado | 26 testes em 5 arquivos |
| Cliente | `npm run build` | aprovado | Vite concluiu; apenas warnings informativos já conhecidos |
| E2E | `npm run e2e -- --reporter=line` | aprovado | 15/15 testes passaram; migrations, seed, servidor e teardown concluíram |
| Banco | `npx prisma migrate deploy` | aprovado | 18 migrations aplicadas; nenhuma migration nova foi necessária no PR2 |

### Implementação do PR2

- `authenticate` agora confirma usuário ativo, papel e organização no banco antes de liberar a rota.
- Mutações diretas de clientes, produtos, kits, cláusulas, orçamentos, usuários e finanças repetem `organizationId` no filtro final.
- Parcelas e logs de despesas usam atualização atômica com filtro relacional do agregado proprietário.
- Criação, edição e duplicação de orçamentos rejeitam referências de cláusulas de outra organização.
- `SUPER_ADMIN` permanece limitado às rotas explícitas de organizações/provisionamento; `/users` é restrito ao `ADMIN` da própria organização.
- O seletor ambíguo do teste E2E do Livro caixa foi tornado determinístico pelos IDs dos filtros; não houve mudança funcional na tela.

Não houve mudança de schema ou migration neste PR2.

## Implementação realizada

- Setup documentado em `README.md` e `docs/GUIA_DE_USO.md`.
- Criado `server/.env.test.example` com placeholders não sensíveis.
- Jest prioriza `.env.test`, mantém access token de teste em 4 horas e fornece defaults para o schema completo.
- Teardown de `quotes.routes.test.ts` não executa deleções quando o setup de banco falha e filtra IDs antes de queries `IN`.
- CI criada em `.github/workflows/ci.yml` com geração explícita do Prisma Client, PostgreSQL efêmero para o servidor e job E2E separado.
- E2E valida Docker antes de iniciar Compose e passa variáveis fake exigidas pelo servidor.
- Artefatos `*.tsbuildinfo`, `test-results`, `playwright-report`, `blob-report` e `.env.test` foram adicionados ao ignore; `test-results/.last-run.json` foi removido do controle de versão.

## Bloqueios de ambiente

Não há bloqueios de ambiente para a baseline nesta execução. O PostgreSQL temporário foi criado pelo Compose, migrations e seed foram aplicados, e o Playwright executou as 15 specs.

O primeiro retry do E2E atingiu o limite de prontidão do servidor durante a subida inicial; a execução seguinte passou sem alteração funcional, indicando instabilidade transitória de inicialização, não falha confirmada do produto.

## Débitos não bloqueadores

- O build do cliente ainda emite warning de chunk acima de 500 kB.
- A instalação do cliente reporta uma vulnerabilidade alta no `npm audit`; a atualização de dependências permanece fora deste ciclo.
- O warning do Vite sobre `configLoader: 'native'` permanece informativo.

## Commits do ciclo

- `bc0fabe` — design da baseline;
- `cd51418` — plano de implementação;
- `f47112f` — setup e documentação;
- `5e9c11e` — Jest determinístico e teardown;
- `f198a33` — CI cliente/servidor;
- `ee61a00` — preflight E2E;
- `e1fa1e5` — higiene de artefatos;
- `7d50182` — geração explícita do Prisma Client na CI e no plano;
- `c793357`, `dca8621`, `370cfcd` — registro e atualização das evidências de baseline.
- `d829ad4` — validação de usuário ativo e compatibilidade do token;
- `63337df` — isolamento multiempresa, referências agregadas e matriz de regressão.

## Decisão

As melhorias de setup, testes e CI estão implementadas e a baseline está **verificada localmente**. O PR2 — Segurança multiempresa — está **pronto para o PR3 — Autenticação e permissões**: cliente, servidor, matriz de isolamento e E2E passaram, sem migration adicional.
