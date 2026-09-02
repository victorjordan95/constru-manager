# Cantrus Fase 0 + PR 1 — Design de Baseline Técnico

**Data:** 2026-09-01  
**Fonte de requisitos:** `C:/Users/PAULO CESAR/Desktop/PRD_CANTRUS_V0.1.md`  
**Status:** aprovado para planejamento e execução do primeiro subprojeto

## Objetivo

Tornar a base atual do Cantrus reproduzível e verificável para que a equipe consiga executar cliente, servidor, banco, testes e validações de integração sem depender de configuração implícita da máquina de desenvolvimento.

Este ciclo cobre a **Fase 0 — Validação e preparação** em paralelo ao **PR 1 — Baseline técnico** da Fase 1 do PRD. Ele não adiciona os módulos de obra, documentos, fotos ou operação comercial SaaS.

## Contexto atual

O repositório é um monorepo com duas aplicações:

- `client/`: React 19 + Vite 8 + TypeScript, TanStack Router, React Query, Zustand, Vitest e ESLint;
- `server/`: Express 5 + TypeScript, Prisma 6, PostgreSQL, Jest e Supertest;
- `e2e/`: Playwright com servidor Vite, servidor Express de teste e PostgreSQL em Docker na porta `5433`.

A base funcional já contém autenticação, organizações, papéis `ADMIN`/`SALES`/`FINANCE`, clientes, produtos, kits, orçamentos versionados, link público, vendas, parcelas, despesas, DRE e livro caixa.

## Evidência da baseline em 2026-09-01

| Verificação | Resultado | Interpretação |
|---|---|---|
| `client: npm run test` | 5 arquivos, 26 testes aprovados | Verde |
| `client: npm run lint` | código de saída 0 | Verde |
| `client: npm run build` | build Vite concluído | Verde, com aviso de chunk acima de 500 kB |
| `server: npm run build` | `tsc` concluído | Verde |
| `server: npm run test -- --runInBand` | falhou ao conectar em `localhost:5432` | Bloqueio de ambiente; teardown de quotes também não é resiliente quando o setup falha |
| `npm run e2e` | falhou ao iniciar `postgres:16-alpine` | Docker Desktop não estava disponível |

O resultado E2E não reproduziu o bloqueio antigo de `POST /auth/login`; a execução parou antes de iniciar o banco e o servidor. O resultado atual deve substituir registros históricos quando houver divergência.

## Decisões de design

### 1. Baseline sem alteração de domínio

Não haverá migration Prisma, novo modelo ou mudança de contrato de negócio neste ciclo. O trabalho estabiliza setup, automação, documentação, isolamento dos testes e evidência. Mudanças funcionais entram nos PRs seguintes somente quando a baseline estiver verde.

### 2. Testes de servidor com banco dedicado

Os testes de integração do servidor devem usar uma URL de banco explicitamente configurada para teste. O setup de Jest fornecerá valores seguros para integrações externas que não são exercitadas pelos testes, sem exigir credenciais reais de Stripe, Cloudinary, Resend ou Gmail.

O banco de teste local continuará sendo o PostgreSQL do `e2e/docker-compose.test.yml` na porta `5433`. A CI usará um serviço PostgreSQL efêmero na porta padrão do job. Nenhum teste poderá apontar implicitamente para um banco de desenvolvimento.

### 3. CI separada por responsabilidade

A pipeline terá jobs independentes para cliente e servidor, com cache baseado nos respectivos lockfiles. O job do servidor iniciará PostgreSQL, aplicará migrations e executará build e Jest. O job do cliente executará lint, testes e build. E2E ficará em job separado, com Docker e artefatos de diagnóstico, para não mascarar a saúde dos testes unitários e de integração.

### 4. Falhas de ambiente devem ser acionáveis

Scripts e documentação devem dizer qual dependência está ausente, qual comando iniciar e qual porta é esperada. O setup E2E deve falhar com uma mensagem específica quando o Docker daemon não estiver disponível. Testes com falha no `beforeAll` não devem produzir erros secundários de teardown com IDs `undefined`.

### 5. Artefatos gerados não pertencem ao controle de versão

Logs, relatórios Playwright, estado da última execução e artefatos TypeScript devem ser ignorados. O repositório deve manter apenas configuração e documentação necessárias para reproduzir os resultados.

## Escopo funcional do ciclo

1. Documentar pré-requisitos, variáveis, comandos de setup, migrations, seed e comandos de verificação.
2. Tornar Jest executável em ambiente limpo com PostgreSQL de teste e placeholders não sensíveis.
3. Tornar os testes de quotes resilientes quando o banco não sobe, evitando falhas de teardown enganadoras.
4. Adicionar CI para cliente e servidor, incluindo banco efêmero no job do servidor.
5. Melhorar o preflight E2E e documentar a dependência do Docker.
6. Remover artefatos gerados do versionamento e atualizar o inventário de falhas conhecidas.
7. Registrar o resultado da baseline e os próximos bloqueios sem esconder limitações ambientais.

## Fora do escopo

- corrigir ou redesenhar regras de orçamento, financeiro ou autorização que não sejam necessárias para tornar a verificação reproduzível;
- adicionar obra, etapas, arquivos, diário, fotos, cobrança recorrente ou onboarding SaaS;
- otimizar o warning de chunk do Vite;
- instalar integrações externas ou usar credenciais reais;
- fazer deploy ou alterar ambientes de produção.

## Critérios de aceite

- uma pessoa com Node, npm, PostgreSQL/Docker e as variáveis documentadas consegue instalar dependências, aplicar migrations, popular seed e executar as verificações;
- CI executa client lint/test/build e server build/test em jobs reproduzíveis;
- server Jest passa quando o PostgreSQL de teste está disponível e falha com causa primária identificável quando não está;
- E2E informa explicitamente a ausência do Docker daemon e, com Docker disponível, alcança o servidor de teste antes de executar a suíte;
- nenhum artefato gerado novo aparece no `git status` após build, Jest ou Playwright;
- o relatório final lista resultados, limitações e débitos sem afirmar que a Fase 1 está concluída;
- todos os testes adicionados cobrem comportamento observável e não dependem de serviços externos reais.

## Arquivos e responsabilidades

- `README.md`: entrada única para setup e links para o guia operacional;
- `docs/GUIA_DE_USO.md`: comandos completos de desenvolvimento, banco e verificação;
- `server/.env.example`: contrato documentado das variáveis de runtime;
- `server/.env.test.example`: valores de teste sem segredos reais;
- `server/jest.setup.ts`: carregamento determinístico das variáveis de teste;
- `server/features/quotes/quotes.routes.test.ts`: teardown seguro após falha de setup;
- `e2e/global-setup.ts`: preflight explícito para Docker e banco;
- `.github/workflows/ci.yml`: pipeline de cliente e servidor;
- `.gitignore`: exclusão de artefatos gerados;
- `docs/superpowers/baselines/2026-09-01-cantrus-phase0-baseline.md`: evidência versionada da execução;
- wiki do projeto: registro durável do estado da baseline e dos bloqueios.

## Riscos e mitigação

- **Portas divergentes (`5432`/`5433`):** deixar a URL de teste explícita por comando/job e documentar a diferença.
- **`.env` local contaminando testes:** definir precedência clara para variáveis de teste e validar o ambiente antes de importar o app.
- **CI verde sem cobertura E2E:** manter E2E em job próprio, obrigatório quando o runner fornecer Docker, com relatório de falha.
- **Mudança acidental no domínio:** bloquear migrations e novas features neste ciclo; qualquer necessidade deve virar subprojeto separado.

## Próximo passo

Com esta especificação aprovada, o plano detalhado deve decompor a execução em tarefas pequenas, cada uma com teste próprio, arquivos exatos e comandos de verificação. A primeira tarefa deve estabelecer o contrato de ambiente antes de alterar o pipeline.
