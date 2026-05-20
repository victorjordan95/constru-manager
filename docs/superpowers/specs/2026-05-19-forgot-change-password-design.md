# Design: Esqueci minha senha + Trocar senha

**Data:** 2026-05-19  
**Status:** Aprovado

---

## Visão Geral

Dois fluxos relacionados à senha:

1. **Esqueci minha senha** — usuário não logado solicita reset via email (token com validade de 1h).
2. **Trocar senha** — usuário logado altera a senha informando a atual + nova.

Provedor de email: **Resend** (API key via `RESEND_API_KEY`).

---

## Banco de Dados

### Novo modelo `PasswordResetToken`

```prisma
model PasswordResetToken {
  id        String    @id @default(cuid())
  token     String    @unique
  userId    String
  user      User      @relation(fields: [userId], references: [id])
  expiresAt DateTime
  usedAt    DateTime?
  createdAt DateTime  @default(now())
}
```

### Mudança no modelo `User`

Adicionar relação inversa:

```prisma
passwordResetTokens PasswordResetToken[]
```

### Migração Prisma

Uma migration nova: `add_password_reset_token`.

---

## Backend

### Arquivo: `server/src/lib/email.ts`

Wrapper para o Resend SDK. Exporta uma função `sendPasswordResetEmail(to, resetLink)`.

### Arquivo: `server/src/features/auth/auth.controller.ts`

Três novos handlers adicionados ao arquivo existente:

#### `POST /auth/forgot-password`

```
Body: { email: string }
```

- Valida email com Zod.
- Busca usuário por email. Se não encontrar, retorna 200 mesmo assim (não vazar existência de email).
- Invalida tokens anteriores do usuário (marca como `usedAt = now()`).
- Gera token seguro com `crypto.randomBytes(32).toString('hex')`.
- Salva `PasswordResetToken` com `expiresAt = now + 1h`.
- Envia email com link `${FRONTEND_URL}/reset-password?token=<token>` via Resend.
- Retorna 200 com mensagem genérica.
- Rate limit: 5 req / 15 min (mesmo padrão do login).

#### `POST /auth/reset-password`

```
Body: { token: string, newPassword: string (min 8) }
```

- Busca token no DB (`usedAt IS NULL`, `expiresAt > now`).
- Se inválido/expirado: 400 `INVALID_TOKEN`.
- Faz hash da nova senha, atualiza `user.passwordHash`.
- Marca token como `usedAt = now()`.
- Retorna 200.

#### `PATCH /auth/change-password`

```
Headers: Authorization: Bearer <accessToken>
Body: { currentPassword: string, newPassword: string (min 8) }
```

- Requer autenticação (`authenticate` middleware).
- Busca usuário pelo `userId` do token JWT.
- Verifica `currentPassword` contra `passwordHash` com bcrypt.
- Se inválido: 400 `INVALID_CURRENT_PASSWORD`.
- Faz hash da nova senha, atualiza `user.passwordHash`.
- Retorna 200.

### Arquivo: `server/src/features/auth/auth.routes.ts`

Novas rotas adicionadas:

```ts
authRouter.post('/forgot-password', forgotPasswordLimiter, forgotPassword);
authRouter.post('/reset-password', resetPassword);
authRouter.patch('/change-password', authenticate, changePassword);
```

### Variável de ambiente nova

```
RESEND_API_KEY=re_...
```

Adicionada ao `env.schema.ts` como `z.string().min(1)`.

---

## Frontend

### Rotas novas (`client/src/router/index.tsx`)

| Rota | Componente | Protegida |
|------|-----------|-----------|
| `/forgot-password` | `ForgotPasswordPage` | Não |
| `/reset-password` | `ResetPasswordPage` | Não |
| `/settings` | `ChangePasswordPage` | Sim |

### `ForgotPasswordPage` (`client/src/features/auth/ForgotPasswordPage.tsx`)

- Campo: email.
- Submit chama `POST /auth/forgot-password`.
- Após retorno (sucesso ou erro de email não encontrado): exibe mensagem genérica — "Se esse email estiver cadastrado, você receberá um link em breve."
- Link "Voltar para login".
- Estilo segue o padrão da `LoginPage` (inline styles, design tokens CSS).

### `ResetPasswordPage` (`client/src/features/auth/ResetPasswordPage.tsx`)

- Lê `?token` da query string via TanStack Router.
- Campos: nova senha + confirmar nova senha.
- Validação no cliente: senhas devem ser iguais e min 8 caracteres.
- Submit chama `POST /auth/reset-password`.
- Sucesso: mostra mensagem + redireciona para `/login` após 2s.
- Erro `INVALID_TOKEN`: mostra mensagem "Link inválido ou expirado. Solicite um novo."

### `ChangePasswordPage` (`client/src/features/auth/ChangePasswordPage.tsx`)

- Rota `/settings`, protegida.
- Campos: senha atual, nova senha, confirmar nova senha.
- Validação no cliente: senhas devem ser iguais e min 8 caracteres.
- Submit chama `PATCH /auth/change-password`.
- Sucesso: toast "Senha alterada com sucesso!".
- Erro `INVALID_CURRENT_PASSWORD`: mensagem inline "Senha atual incorreta."

### `LoginPage` — adição

Link "Esqueceu sua senha?" abaixo do campo de senha, navegando para `/forgot-password`.

### `AppLayout` / Sidebar — adição

Link "Configurações" no sidebar apontando para `/settings`.

---

## Segurança

- `forgot-password` não vaza existência de email (sempre retorna 200).
- Token com 32 bytes de entropia (`crypto.randomBytes`).
- Validade de 1h; uso único (marcado com `usedAt`).
- Tokens anteriores invalidados ao criar novo.
- Rate limit em `forgot-password` (5/15min) e `reset-password` (implicitamente pelo token único).
- `change-password` exige senha atual correta e autenticação JWT.

---

## Arquivos a criar/modificar

### Criar
- `server/src/lib/email.ts`
- `client/src/features/auth/ForgotPasswordPage.tsx`
- `client/src/features/auth/ResetPasswordPage.tsx`
- `client/src/features/auth/ChangePasswordPage.tsx`

### Modificar
- `server/src/prisma/schema.prisma` — novo modelo + relação
- `server/src/config/env.schema.ts` — `RESEND_API_KEY`
- `server/src/features/auth/auth.controller.ts` — 3 novos handlers
- `server/src/features/auth/auth.routes.ts` — 3 novas rotas
- `client/src/router/index.tsx` — 3 novas rotas
- `client/src/features/auth/LoginPage.tsx` — link "Esqueceu sua senha?"
- `client/src/layouts/AppLayout.tsx` — link Settings no sidebar
