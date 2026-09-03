# Cantrus PR3 — Autenticação, Sessões e Permissões

**Data:** 2026-09-03  
**Escopo:** Épicos 1.2 e 1.3 da Fase 1 do PRD, sobre a base do PR2 já verificada.

## Objetivo

Garantir que login, refresh, logout, troca/reset de senha e autorização funcionem como um fluxo de sessão revogável e que a API e a aplicação web apliquem a mesma matriz de papéis. O usuário desativado, a sessão encerrada ou o refresh token reutilizado não poderá obter ou continuar usando acesso protegido.

## Estado encontrado

- Login, refresh, logout, recuperação de senha e troca de senha já existem.
- Refresh tokens são armazenados em cookie HttpOnly, mas a blacklist atual é somente em memória e o endpoint de refresh ainda não confirma usuário ativo, papel e organização no banco.
- O middleware do PR2 confirma usuário ativo e compatibilidade do JWT, mas não revoga access tokens após logout.
- A API aplica `authorize`, porém algumas rotas de tela dependem apenas da API para negar acesso direto; o menu de `SUPER_ADMIN` ainda mostra `/users`, embora esse endpoint esteja limitado ao `ADMIN` no PR2.

## Decisão arquitetural

### Sessões persistentes

Adicionar o modelo `AuthSession` ao Prisma:

- `id` identificador aleatório da sessão;
- `userId` com relação ao usuário e deleção em cascata;
- `tokenHash` SHA-256 do refresh token, nunca o token em claro;
- `expiresAt`, `revokedAt`, `lastUsedAt` e `createdAt`;
- índices para `userId`, validade e revogação.

O login cria uma sessão, emite access/refresh JWT com `sessionId` e salva somente o hash do refresh. O refresh exige assinatura válida, sessão não revogada, hash correspondente, validade, usuário ativo e compatibilidade de papel/organização. Cada refresh revoga a sessão anterior e cria uma nova; o token anterior não pode ser reutilizado. O logout revoga a sessão indicada pelo access token e limpa o cookie.

Tokens antigos sem `sessionId` continuam aceitos somente durante a janela de compatibilidade da implantação, sujeitos à expiração e à validação de usuário do PR2. Todos os tokens emitidos por login/refresh depois do PR3 serão vinculados a uma sessão persistente. Esse comportamento evita invalidar fixtures legadas e permite migração sem aceitar sessão nova sem registro.

### Senha e revogação

Reset de senha deve atualizar usuário e marcar o token como usado na mesma transação, com uma condição atômica de token não usado e não expirado. Troca/reset revoga as sessões ativas do usuário, exigindo novo login. O endpoint de esquecimento mantém resposta genérica para não revelar existência de e-mail.

### Permissões

O backend continua sendo a autoridade final:

- `ADMIN`: administração da própria organização, cadastros, orçamentos e financeiro;
- `SALES`: clientes, leitura de catálogo e orçamentos;
- `FINANCE`: financeiro e despesas;
- `SUPER_ADMIN`: somente organizações/provisionamento explícitos.

No frontend, um helper único de papéis será usado pelos `beforeLoad` das rotas protegidas e pelo menu. Navegar diretamente para uma tela sem permissão redireciona para `/home`; chamar a API diretamente continua retornando `403`.

## Componentes e limites

- `server/src/prisma/schema.prisma`: modelo persistente e relação do usuário.
- `server/src/features/auth/auth.service.ts`: hash de token, claims e primitivas de sessão.
- `server/src/features/auth/auth.controller.ts`: criação, rotação, logout e revogação de sessões.
- `server/src/middlewares/authenticate.ts`: validação do usuário e da sessão quando `sessionId` existir.
- `server/src/features/auth/auth.password.routes.test.ts` e `auth.routes.test.ts`: contratos de fluxo de autenticação.
- `client/src/router/permissions.ts`: matriz e guard de papéis.
- `client/src/router/index.tsx` e `client/src/layouts/AppLayout.tsx`: proteção de navegação e menu coerente.

Não haverá alteração em signup, cobrança Stripe ou no modelo de organizações além da relação de sessão necessária para autenticação.

## Erros e comportamento público

- Credenciais inválidas, token inválido, sessão revogada, usuário inativo ou mismatch de papel/organização: `401` sem detalhes que permitam enumeração.
- Refresh token reutilizado: `401 TOKEN_REUSED` e cookie removido quando aplicável.
- Papel insuficiente em endpoint conhecido: `403 FORBIDDEN`.
- Reset inválido/usado/expirado: `400 INVALID_TOKEN`.
- Forgot-password para e-mail existente ou inexistente: mesma resposta `200` e mesma mensagem.
- Endpoints públicos por `publicToken` permanecem sem autenticação.

## Verificação e saída

Testes devem cobrir login criando sessão, refresh rotacionando e invalidando o token anterior, refresh de usuário desativado/movido, logout revogando access/refresh, troca/reset revogando sessões, uso único concorrente de reset e guards de UI por papel. A saída exige migrations aplicáveis do zero, build/lint, suítes completas do servidor e cliente e E2E dos fluxos autenticados.

Critério de saída: nenhuma sessão nova é emitida sem registro persistente; logout, desativação e alteração de senha impedem reutilização; as rotas protegidas da UI e API compartilham a matriz prevista; todos os testes passam.
