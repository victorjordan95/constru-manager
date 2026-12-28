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

- O *Pre-Deploy Command* roda **uma vez por deploy**, antes de trocar o tráfego para a versão nova. Se falhar, o Railway **não** publica a versão nova e a antiga continua no ar.
- O script `db:migrate:deploy` usa o schema de `server/package.json#prisma`, então dispensa `--schema`.
- O pre-deploy roda no diretório raiz do serviço. Se o Root Directory do serviço não for `server`, use `cd server && npm run db:migrate:deploy`.

## Por que não usamos `railway.json` no repositório

- O Railway marcou o *Config as Code* (`railway.json`/`railway.toml`) como **descontinuado**, com suporte para serviços antigos só até 2027-01-01.
- Valores no arquivo **sobrescrevem** o painel, então um arquivo errado mudaria o deploy de produção sem aparecer no painel.
- A troca é de dois campos, e quem tem acesso ao painel faz em um minuto, com controle total.

## Como conferir depois da troca

1. Faça um deploy. Nos logs do deploy deve aparecer a etapa de pre-deploy com `No pending migrations to apply.` ou a lista de migrações aplicadas.
2. Os logs do serviço em execução devem começar direto pelo `node dist/server.js`, sem a saída do Prisma.
3. `GET /health` deve responder normalmente.

## Como reverter

Voltar o *Custom Start Command* para o valor anterior e apagar o *Pre-Deploy Command*.
