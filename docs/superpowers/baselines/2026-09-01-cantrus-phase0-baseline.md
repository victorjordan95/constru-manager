# Cantrus Fase 0 — Baseline Técnico

**Data da execução:** 2026-09-01  
**Escopo:** setup, qualidade e verificação; sem mudança de domínio.

**Retomada:** 2026-09-02 — Docker Desktop foi solicitado, mas o daemon não iniciou; não há serviço ou binário PostgreSQL instalado localmente.

## Resultados atuais

| Área | Comando | Resultado | Evidência |
|---|---|---|---|
| Cliente | `npm run test` | 26 testes aprovados | Vitest, 5 arquivos |
| Cliente | `npm run lint` | aprovado | código de saída 0 |
| Cliente | `npm run build` | aprovado | Vite concluiu; warning de chunk acima de 500 kB e aviso `configLoader: 'native'` |
| Servidor | `npx prisma generate` | aprovado após workaround local temporário de certificado | Prisma Client v6.19.3 gerado |
| Servidor | `npx prisma validate` | aprovado com `DATABASE_URL` explícita | schema Prisma válido |
| Servidor | `npm run build` | aprovado | `tsc` concluiu após geração do Prisma Client |
| Servidor | `npm test -- --runInBand` | 10 suites aprovadas e 10 bloqueadas | 50 testes passaram; 170 dependem de PostgreSQL em `localhost:5433` |
| Servidor | testes de contrato/auth | aprovado | 15 testes após setup determinístico |
| E2E | `npx tsc -p e2e/tsconfig.json --noEmit` | aprovado | TypeScript E2E |
| E2E | `npm run e2e` | bloqueado antes das specs | Docker Desktop indisponível; preflight agora informa o comando de recuperação |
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

1. Para concluir Jest de integração local, iniciar um PostgreSQL de teste compatível com a URL documentada em `localhost:5433`, ou executar o job `server` da CI.
2. Para executar Playwright localmente, iniciar Docker Desktop antes de `npm run e2e`.
3. Neste host, o download do engine Prisma falhou por certificado durante o primeiro `prisma generate`; o client foi gerado apenas com um workaround temporário local. A CI chama `prisma generate` explicitamente e não desabilita TLS.

Esses bloqueios impedem declarar a suíte completa verde localmente, mas não representam falha funcional confirmada do produto.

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
- `e1fa1e5` — higiene de artefatos.
- `7d50182` — geração explícita do Prisma Client na CI e no plano.

## Decisão

As melhorias de setup, testes e CI estão implementadas. A baseline fica **parcialmente verificada** até PostgreSQL e Docker estarem disponíveis para uma execução completa. O PR 2 — Segurança multiempresa — permanece pendente desse fechamento; não deve ser marcado como pronto por inferência.
