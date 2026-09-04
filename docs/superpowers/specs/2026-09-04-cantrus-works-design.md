# Cantrus Fase 4 — Obras e cronograma simples

**Data:** 2026-09-04  
**Status:** Aprovado para implementação  
**Decisão de cardinalidade:** uma Obra por venda aceita

## Objetivo

Transformar a venda aceita em um acompanhamento operacional simples da execução. O usuário precisa abrir o sistema e responder rapidamente: quais obras estão atrasadas, qual é a próxima etapa e quanto já foi concluído.

## Requisitos do PRD cobertos

- criar a entidade Obra a partir da venda aceita;
- exibir cliente, endereço, responsável, datas, valor e status;
- visão geral da obra;
- etapas com nome, responsável, prazo, ordem e situação;
- modelos reutilizáveis por tipo de obra;
- progresso calculado a partir das etapas;
- observações e histórico básico;
- painel de obras atrasadas, em andamento e concluídas;
- sinalização de etapas e obras atrasadas.

## Decisões de domínio

### Obra e venda

`Work.saleId` será único. O aceite de orçamento cria `Sale` e `Work` na mesma transação; se uma das criações falhar, nenhuma é persistida. A obra recebe o nome inicial `Obra #<número>` ou o nome do orçamento, pode ser editada, e herda o cliente e o valor por meio de `Sale -> Quote -> Client`.

O cliente e o total não serão duplicados na Obra. Assim, o valor financeiro permanece no Livro Caixa/Financeiro e a identificação do cliente permanece no orçamento. O endereço é específico da execução e fica na Obra.

### Estados

Obra: `PLANNING`, `IN_PROGRESS`, `PAUSED`, `COMPLETED`, `CANCELLED`.  
Etapa: `PENDING`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`.

O progresso é `etapas concluídas / etapas não canceladas`. Sem etapas, o progresso é zero. Ao concluir a última etapa, o sistema não força silenciosamente o status da obra; ele sugere `CONCLUÍDA` na interface e a alteração explícita de status gera histórico. Isso evita que uma etapa marcada por engano feche a obra sem decisão do responsável.

Uma etapa está atrasada quando tem prazo anterior ao início do dia atual e não está concluída/cancelada. Uma obra está atrasada quando possui etapa atrasada ou quando sua data final planejada passou e ela não está concluída/cancelada.

### Responsável e permissões

O responsável é um usuário ativo da mesma organização. Como o produto ainda não possui papel de campo, a seleção aceita usuários da organização e não cria um novo papel nesta fase.

- `ADMIN`, `SALES` e `FINANCE` podem consultar obras;
- `ADMIN` e `SALES` podem criar/editar obras, etapas, notas e aplicar modelos;
- apenas `ADMIN` gerencia modelos;
- `SUPER_ADMIN` continua no fluxo de organizações, sem acesso operacional da organização.

Todas as consultas e mutações validam `organizationId` no servidor. IDs de outra organização retornam `404` para não revelar existência.

## Modelo de dados

Adicionar ao Prisma:

- `Work`: `organizationId`, `saleId @unique`, `name`, `address`, `responsibleUserId`, `plannedStartAt`, `plannedEndAt`, `status`, timestamps;
- `WorkStage`: `workId`, `name`, `responsibleUserId`, `dueDate`, `order`, `status`, `completedAt`, timestamps;
- `WorkTemplate`: `organizationId`, `name`, `isActive`, timestamps;
- `WorkTemplateStage`: `templateId`, `name`, `order`, `defaultDays` opcional;
- `WorkNote`: `workId`, `authorUserId` opcional, `body`, `createdAt`.

`AuditEvent` já existente será reutilizado para a história básica de criação, edição de dados/status, aplicação de modelo, alteração/conclusão de etapa e criação de observação. Não haverá uma segunda tabela de histórico duplicando esse mecanismo.

## API

Rotas autenticadas sob `/works`:

- `GET /works?status=&search=` — lista resumida com progresso, próxima etapa e atraso;
- `GET /works/:id` — detalhe com venda, cliente, etapas, notas e histórico;
- `PUT /works/:id` — edita nome, endereço, responsável, datas e status;
- `POST /works/:id/stages` — cria etapa;
- `PATCH /works/:id/stages/reorder` — persiste a ordem completa;
- `PATCH /works/:id/stages/:stageId` — edita situação, nome, responsável e prazo;
- `DELETE /works/:id/stages/:stageId` — remove etapa não iniciada;
- `POST /works/:id/templates/:templateId/apply` — aplica modelo, preservando etapas existentes;
- `POST /works/:id/notes` — cria observação;
- `GET /works/templates` — lista modelos ativos;
- `POST /works/templates` — cria modelo;
- `PUT /works/templates/:id` — edita nome/etapas;
- `DELETE /works/templates/:id` — desativa modelo.

Datas serão recebidas como ISO 8601, armazenadas como `DateTime`, e exibidas em `pt-BR`. O servidor rejeita nome vazio, prazo inválido, responsável fora da organização, ordem duplicada e aplicação de modelo de outra organização.

## Telas e direção visual

### `/works` — Painel de Obras

Hierarquia:

1. título “Obras” e ação “Nova obra” apenas se houver uma venda aceita sem obra (no fluxo normal a criação acontece pelo aceite);
2. quatro números operacionais: em andamento, atrasadas, concluídas e progresso médio;
3. busca por obra/cliente e filtros de status;
4. lista com obra/cliente, status, barra de progresso, próxima etapa/prazo, valor e ação “Abrir”.

O alerta de atraso usa texto e ícone, não apenas cor. O estado vazio explica que uma Obra nasce de uma venda aceita e oferece atalho para Orçamentos. O estado sem resultados preserva os filtros e oferece “Limpar filtros”.

### `/works/$id` — Visão da obra

No topo: breadcrumb, nome editável, cliente, valor da venda, status explícito e resumo de datas. O conteúdo principal é a timeline de etapas ordenada, com ação clara para adicionar, reordenar e concluir. À direita no desktop (abaixo no mobile): detalhes da execução, modelo aplicável, observações e histórico.

No celular, a timeline permanece vertical, cada etapa vira um cartão com prazo/status/ação, e detalhes secundários ficam em `details` para reduzir rolagem inicial. Não haverá modal para a tarefa principal de adicionar/editar etapa; formulário inline mantém o contexto.

### `/works/templates` — Modelos

Área administrativa simples para criar, editar, desativar e ordenar modelos. O mesmo editor de etapas será reutilizado no modelo e na obra, evitando duas linguagens de interação.

### Crítica visual Impeccable

Registro: `product`. Direção: quadro operacional claro, alto contraste, superfície clara e acentos restritos a estado/atenção. A cena de uso é um gestor consultando a obra em um escritório improvisado no canteiro, com luz irregular e pouco tempo para interpretar a tela. A composição prioriza números, prazos e a próxima ação.

Âncoras de familiaridade: clareza de status do Stripe Dashboard, datas do Google Calendar e acompanhamento de projeto do Basecamp; a identidade do Cantrus vem da densidade operacional, nomenclatura brasileira e leitura “próximo passo/atraso”, não de um dashboard SaaS genérico.

Guardrails: sem gradientes decorativos, sem ícones emoji como informação primária, sem esconder atraso em cor isolada, sem layout mobile com tabela ilegível, sem modal-first para ações de acompanhamento. Estados de loading, erro, vazio, sucesso, foco e disabled devem existir.

## Critérios de aceite

1. Aceitar um orçamento cria exatamente uma venda e uma obra vinculada; repetir o aceite não cria duplicata.
2. A obra aparece na lista com cliente, valor, status e progresso.
3. O usuário autorizado consegue editar dados, criar/reordenar/concluir etapas e registrar observações.
4. Progresso e atraso são recalculados depois de cada mutação.
5. Aplicar modelo cria uma cópia das etapas e não altera o modelo nem duplica etapas se a requisição for repetida com o mesmo token de interface.
6. Modelos ficam restritos ao ADMIN e dados de outra organização não vazam.
7. Os fluxos principais funcionam em desktop e viewport de 390px sem overflow horizontal.
8. Testes unitários, integração, build/lint e E2E passam.
