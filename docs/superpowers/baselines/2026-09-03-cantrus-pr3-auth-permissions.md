# Cantrus Fase 1 PR3 — Baseline de Autenticação e Permissões

**Data da execução:** 2026-09-03
**Escopo:** sessões persistentes, rotação de refresh tokens, revogação de senha/logout e matriz de permissões do frontend.

## Resultado

| Área | Resultado | Evidência |
|---|---|---|
| Auth service | aprovado | 12 testes de claims, hash e expiração |
| Auth HTTP | aprovado | 27 testes de login, refresh, logout, reset e change-password |
| Servidor | aprovado | 22 suítes / 262 testes; build TypeScript aprovado |
| Prisma | aprovado | migration `20260903031518_add_auth_sessions`; 19 migrations aplicadas em banco limpo |
| Cliente | aprovado | 6 arquivos / 43 testes; lint e build Vite aprovados |
| E2E | aprovado | 15/15 specs autenticadas passaram |

## Segurança verificada

- Refresh tokens são vinculados a `AuthSession` por hash SHA-256 e `sessionId`.
- Rotação atômica revoga o token anterior; replay retorna `TOKEN_REUSED`.
- Logout, reset e troca de senha revogam sessões; access tokens revogados falham no middleware.
- Refresh rejeita usuário desativado ou com papel alterado.
- Guards cobrem rotas e subrotas comerciais, financeiras, administrativas e de organizações.
- `SUPER_ADMIN` não recebe acesso tenant a `/users` nem ações de edição de orçamentos.

## Avisos não bloqueadores

- Vite continua exibindo o aviso futuro sobre `configLoader: 'native'` e os warnings informativos de chunk.
- `npm ci` reporta vulnerabilidades existentes nas dependências do servidor/cliente; atualização de dependências fica para ciclo próprio.

## Próximo gate

PR3 está pronta para revisão/merge. PR4 deve tratar CRUD comercial e iniciar por design/plan separado, preservando a matriz de segurança e as migrations já aplicadas.
