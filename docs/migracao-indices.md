# Migrações de índice: conferir e recuperar índice inválido

As migrações de índice usam `CREATE INDEX CONCURRENTLY IF NOT EXISTS` (não bloqueiam leitura nem escrita e podem ser repetidas).

## O risco

Se a criação concorrente for interrompida no meio (limite de tempo da consulta, queda de conexão, deploy cancelado), o Postgres deixa o índice registrado como **INVALID**: ele existe, ocupa espaço, mas não é usado nas consultas.

Pior: na nova tentativa, o `IF NOT EXISTS` vê que o nome já existe e **pula** a criação. O `prisma migrate deploy` retorna sucesso e o índice continua inválido. (Reproduzido no banco de teste: `resolve --rolled-back` + novo deploy = código 0 e índice ainda INVALID.)

## Depois de todo deploy com migração de índice

```bash
cd server
npm run db:check-indexes
```

- Sai com **0** e `OK: nenhum índice inválido.` quando está tudo certo.
- Sai com **1** e lista os índices inválidos (nome e tabela) quando há problema. Siga o roteiro abaixo.
- Sai com **2** se não conseguir consultar o banco (não imprime a URL nem a senha).
- Só lê o catálogo do Postgres; não altera nada.
- Em produção, quem tem acesso roda com a URL do banco de produção (por exemplo `railway run npm run db:check-indexes`, a partir da pasta `server`).

## Roteiro de recuperação (nesta ordem)

1. **Conferir quais estão inválidos:**
   ```sql
   SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
   ```
2. **Apagar cada índice inválido**, sem bloquear a tabela (um comando por vez, fora de transação):
   ```sql
   DROP INDEX CONCURRENTLY IF EXISTS "Nome_do_indice_idx";
   ```
3. **Só depois**, se a migração ficou marcada como falha no Prisma, marcá-la como revertida:
   ```bash
   npx prisma migrate resolve --rolled-back <nome_da_migracao>
   ```
   (Se a migração aparece como aplicada, mas o índice estava inválido, apague a linha dela: `DELETE FROM "_prisma_migrations" WHERE migration_name = '<nome_da_migracao>';`)
4. **Novo deploy** (ou `npx prisma migrate deploy`): agora o índice é criado do zero.
5. **Revalidar:** `npm run db:check-indexes` deve sair com 0.

Se o passo 2 for pulado, o passo 4 "dá certo" e o índice continua inválido. A ordem importa.

## Limite de tempo durante a migração (`statement_timeout`)

O Postgres padrão não tem limite de tempo por consulta. O problema só aparece se o banco ou o usuário tiverem `statement_timeout` configurado.

Testamos na prática (Prisma 6.19, Postgres 16, tabela com 2 milhões de linhas e `statement_timeout = 300ms` no banco):

| Opção | Resultado |
|---|---|
| `SET statement_timeout = 0;` no mesmo arquivo da migração, antes do `CREATE INDEX CONCURRENTLY` | **Não funciona.** O Prisma envia o arquivo inteiro de uma vez; o Postgres trata como transação implícita e recusa: `CREATE INDEX CONCURRENTLY cannot run inside a transaction block`. |
| `SET statement_timeout = 0;` sozinho em uma migração anterior | Funcionou, mas depende de o Prisma usar a mesma conexão para as migrações seguintes (detalhe interno, não garantido) e não protege a nova tentativa depois de um `resolve`. **Não adotado.** |
| Desligar o limite só na conexão da migração, pela URL: `?options=-c%20statement_timeout%3D0` | **Funcionou.** Vale só para quem usa essa URL; o servidor continua com o seu limite. |

Recomendação, se o banco de produção tiver `statement_timeout`: usar a URL com `options=-c statement_timeout=0` **apenas** no comando de migração (pre-deploy). Isso é configuração de ambiente, **não foi feito** neste PR.

Sobre `lock_timeout`: não configurar um valor baixo para migrações concorrentes. O `CREATE INDEX CONCURRENTLY` espera transações antigas terminarem; se o `lock_timeout` estourar, ele falha e deixa o índice INVALID do mesmo jeito. O padrão do Postgres (sem limite) é o seguro aqui.
