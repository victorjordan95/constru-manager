# Cantrus

SaaS para pequenas empresas de reformas e construção: orçamento, aprovação, vendas, recebimentos, despesas e acompanhamento financeiro.

## Estrutura

- `client/`: aplicação React + Vite;
- `server/`: API Express + Prisma;
- `e2e/`: suíte Playwright com PostgreSQL isolado em Docker;
- `docs/GUIA_DE_USO.md`: setup completo, seed, rotas e fluxo principal.

## Pré-requisitos

- Node.js 22 ou superior;
- npm;
- PostgreSQL para desenvolvimento ou Docker Desktop para os testes E2E;
- Docker Desktop iniciado para `npm run e2e`.

## Verificação rápida

```powershell
Push-Location server
npm ci
npx prisma generate
Pop-Location
Push-Location client
npm ci
npm run lint
npm run test
npm run build
Pop-Location
```

Para o setup completo, incluindo banco, migrations, seed, testes de integração e E2E, consulte [`docs/GUIA_DE_USO.md`](docs/GUIA_DE_USO.md).

## Documentos de implementação

- [`PRD_CANTRUS_V0.1.md`](C:/Users/PAULO%20CESAR/Desktop/PRD_CANTRUS_V0.1.md): requisitos do produto;
- [`design da baseline`](docs/superpowers/specs/2026-09-01-cantrus-phase0-baseline-design.md);
- [`plano da baseline`](docs/superpowers/plans/2026-09-01-cantrus-phase0-baseline.md).
