# Deploy no Railway: migrações fora da partida

## Problema

Hoje o comando de início do servidor (configurado no painel do Railway) roda `prisma migrate deploy` antes do `npm start`. Isso causa três problemas:

- **Partida mais lenta:** toda vez que o serviço inicia, reinicia ou acorda, ele espera o Prisma conectar e conferir as migrações, mesmo sem migração nova.
- **Falha confusa:** se uma migração falhar, o processo cai em loop de reinício, em vez de o deploy simplesmente não entrar no ar.
- **Corrida:** com mais de uma réplica, cada uma tenta migrar ao mesmo tempo.

## Mudança recomendada (feita no painel, por quem tem acesso)

Serviço do **server**, em *Settings → Deploy*:

| Campo | Hoje | Depois |
|---|---|---|
| Pre-Deploy Command | (vazio) | `npm run db:migrate:deploy` |
| Custom Start Command | `npx prisma migrate deploy ... && npm start` | `npm start` |

- O *Pre-Deploy Command* roda **antes** do comando de início. Se ele terminar com erro (saída diferente de zero), o deploy novo **não** acontece.
  Fontes: [Pre-Deploy Command](https://docs.railway.com/deployments/pre-deploy-command) e [Deployments reference](https://docs.railway.com/deployments/reference).
- O script `db:migrate:deploy` usa o schema de `server/package.json#prisma`, então dispensa `--schema`.
- O script está em `server/package.json`. Se o Root Directory do serviço não for `server`, use `cd server && npm run db:migrate:deploy`.

## Por que não usamos `railway.json` no repositório

- Para não sobrescrever as configurações do painel de produção.
- A troca é de dois campos, feita no painel por quem tem acesso.

## Como conferir depois da troca

1. Faça um deploy. Nos logs do deploy deve aparecer a etapa de pre-deploy com `No pending migrations to apply.` ou a lista de migrações aplicadas.
2. Os logs do serviço em execução devem começar direto pelo `node dist/server.js`, sem a saída do Prisma.
3. `GET /health` deve responder normalmente.

## Como reverter

Voltar o *Custom Start Command* para o valor anterior e apagar o *Pre-Deploy Command*.
