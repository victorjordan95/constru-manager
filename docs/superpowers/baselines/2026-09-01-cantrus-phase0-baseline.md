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

## Decisão

As melhorias de setup, testes e CI estão implementadas e a baseline está **verificada localmente**: cliente, servidor e E2E passaram. O PR 2 — Segurança multiempresa — permanece pendente; não deve ser marcado como pronto por inferência.
