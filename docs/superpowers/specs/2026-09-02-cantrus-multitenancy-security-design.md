# Cantrus PR2 — Segurança Multiempresa

**Data:** 2026-09-02  
**Escopo:** Fase 1 do PRD; isolamento por organização e autorização do núcleo existente.

## Objetivo

Garantir que usuários de uma organização não consigam ler, alterar ou excluir dados pertencentes a outra organização, mesmo manipulando IDs, corpos de requisição ou referências aninhadas. O PR também fecha o requisito de que usuário desativado não continue usando rotas protegidas com um token ainda válido.

## Estado encontrado

Os modelos principais já carregam `organizationId`: `Client`, `Product`, `Kit`, `Quote`, `Expense`, `CashTransaction`, `FinanceSettings` e `Clause`. A maior parte das listagens já filtra esse campo, mas algumas mutações fazem a segunda operação somente por `id`; usuários, orçamentos, referências de itens/cláusulas e recursos financeiros precisam de uma revisão uniforme.

## Decisão arquitetural

Será usado escopo explícito na camada de serviço:

- o tenant de uma rota autenticada vem do JWT validado, nunca do corpo ou query do cliente;
- buscas por recurso retornam `NOT_FOUND` quando o ID pertence a outro tenant, evitando enumeração;
- updates/deletes incluem `id` e `organizationId` na mesma operação sempre que o Prisma permitir;
- recursos indiretos usam relação até o agregado dono: parcelas e vendas via orçamento, logs via despesa, itens e estoque via produto/kit;
- referências cruzadas em criação/edição são rejeitadas como `INVALID_ITEM`/`NOT_FOUND` quando não pertencem ao tenant;
- `SUPER_ADMIN` mantém acesso global somente nas rotas administrativas explícitas de organizações e provisionamento;
- endpoints públicos por `publicToken` continuam sem login e permanecem limitados ao orçamento identificado pelo token único;
- não haverá migration neste PR, salvo descoberta de uma lacuna estrutural que torne o isolamento impossível.

## Autenticação e papéis

O middleware `authenticate` continuará verificando assinatura e expiração, mas também confirmará no banco que o usuário existe, está ativo e mantém a organização indicada no token. Tokens antigos de usuário desativado ou movido serão rejeitados com `401 UNAUTHORIZED`. `authorize` continuará respondendo `403 FORBIDDEN` para papéis não permitidos.

## Verificação

Os testes de rota criarão duas organizações, usuários e dados equivalentes. Para cada agregado aplicável serão cobertos listagem, consulta por ID, edição, exclusão e referências cruzadas. O conjunto também validará que um usuário desativado perde acesso, que `SUPER_ADMIN` acessa apenas operações globais autorizadas e que rotas públicas continuam funcionando sem vazar dados adicionais.

Critério de saída: testes de isolamento passam, suíte completa do servidor passa com PostgreSQL, E2E continua verde, e nenhum código de domínio aceita `organizationId` arbitrário vindo do cliente.

## Resultado da execução

**Verificado em:** 2026-09-03

- `npm run build` do servidor: aprovado.
- Suíte completa do servidor: 22 suítes e 253 testes aprovados.
- Cliente: lint aprovado, 26 testes aprovados e build aprovado.
- E2E: 15/15 testes aprovados com Compose, 18 migrations, seed, servidor e teardown.
- Não foi necessária migration nova; o isolamento usa as colunas e relações existentes.
- Gate: **PR2 pronto para o PR3 — Autenticação e permissões.**
