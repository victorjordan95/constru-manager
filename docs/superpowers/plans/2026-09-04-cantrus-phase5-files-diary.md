# Plano de Implementação: Cantrus Fase 5A, arquivos, fotos e diário

> Executar em ciclos RED → GREEN → REFACTOR. O escopo termina nesta fatia vertical; relatório PDF e filtros avançados não entram nesta rodada.

**Objetivo:** entregar arquivos protegidos e diário da obra no detalhe existente, com isolamento multiempresa, Cloudinary autenticado, auditoria e cobertura de integração/E2E.

**Arquitetura:** Prisma/PostgreSQL, Express + Zod + Multer no servidor, Cloudinary autenticado para assets, TanStack Query no cliente, formulário inline no `WorkDetailPage`.

## Tarefa 1: Baseline e contrato

**Arquivos:** esta spec, este plano, `server/src/features/works/*`.

1. Confirmar branch isolada e `git diff --check`.
2. Manter o contrato existente de Obras, acrescentando somente `files` e `diaryEntries` ao detalhe.
3. Registrar limites, categorias, papéis e caminho de rollback na documentação.

**Verificação:** spec e plano presentes, worktree sem mudanças funcionais prévias e `git diff --check` sem saída.

## Tarefa 2: Migration expand segura

**Arquivos:** `server/src/prisma/schema.prisma`, `server/src/prisma/migrations/20260904170000_add_work_assets_and_diary/migration.sql`.

1. RED: adicionar testes de integração que esperem arquivos/diário, isolamento cross-tenant, permissões e cleanup em falha.
2. Adicionar `WorkFileCategory`, `WorkFile` e `WorkDiaryEntry`, com `organizationId`, índices e cascatas explícitas.
3. Gerar a migration sem alterar dados históricos ou exigir backfill.
4. Gerar Prisma Client e validar o schema.

**Verificação:** teste RED observado antes da implementação; `npx prisma validate`; `npx prisma generate`; migration limpa.

## Tarefa 3: Storage protegido

**Arquivos:** `server/src/lib/cloudinary.ts`, `server/src/features/works/works.storage.ts` e testes.

1. RED: testar que o upload retorna `publicId`, `resourceType` e `format`, e que a URL de leitura é autenticada/temporária.
2. Implementar upload por buffer com `type: authenticated`, `resource_type: auto`, e helper de URL assinado.
3. Implementar destruição best-effort para rollback e exclusão.
4. Não alterar o helper de logo existente.

**Verificação:** testes focados verdes e TypeScript sem `any` desnecessário.

## Tarefa 4: Serviço, validação e rotas

**Arquivos:** `server/src/features/works/works.types.ts`, `works.service.ts`, `works.controller.ts`, `works.routes.ts`.

1. RED: cobrir upload válido mockando somente a fronteira Cloudinary, MIME inválido, tamanho acima do limite, arquivo ausente, leitura FINANCE, escrita FINANCE bloqueada, cross-tenant, diário sem corpo/data e delete cross-tenant.
2. Criar mappers para arquivo e entrada de diário que só montem `downloadUrl` após a consulta tenant-safe.
3. Usar Multer memory storage, `single('file')` para arquivo e `array('photos', 10)` para diário, com limite de 10 MB.
4. Persistir metadata e auditoria em transação; em falha, remover assets já enviados.
5. Incluir arquivos/diário no `GET /works/:id` para a tela carregar em uma requisição.
6. Posicionar rotas fixas e subrotas antes do `GET /works/:id`, sem quebrar templates/etapas/notas.

**Verificação:** integração de Works verde, build do servidor verde, testes de isolamento e papéis verdes.

## Tarefa 5: Contratos e hooks do cliente

**Arquivos:** `client/src/features/works/types.ts`, `api.ts`, `hooks.ts`, `works.utils.ts`.

1. RED: testar labels de categoria, formatação de tamanho e montagem de `FormData`.
2. Adicionar tipos de arquivo/diário e funções Axios de upload, delete e diário.
3. Invalidar `['works']` e `['works', id]` após mutações.
4. Preservar ISO na fronteira API e formatar datas somente na apresentação.

**Verificação:** testes de Works e TypeScript verdes.

## Tarefa 6: Interface inline e responsiva

**Arquivos:** `client/src/features/works/WorkDetailPage.tsx`, `client/src/features/works/works.css`.

1. RED: cobrir estado vazio, erro de upload, upload desabilitado para FINANCE, criação de diário, galeria de fotos e filtro de categoria.
2. Adicionar seção “Arquivos e fotos” com busca/categoria, input acessível, descrição, lista e thumbnail.
3. Adicionar seção “Diário da obra” com data, texto, fotos múltiplas e timeline.
4. Reutilizar botões, campos, toast e estados existentes; não introduzir modal ou biblioteca nova.
5. Garantir `object-fit`, links protegidos, `alt` com nome do arquivo, foco e quebra em 390 px.

**Verificação:** Vitest, lint, build e detector Impeccable sem achados bloqueadores.

## Tarefa 7: E2E e análise visual

**Arquivos:** `e2e/specs/works.spec.ts`, fixtures somente se necessário.

1. RED: adicionar jornada autenticada de diário sem fotos e verificar timeline, data e texto.
2. Executar fluxo de upload com mock de rota somente se o fixture de Cloudinary não puder usar storage real sem dado externo; manter integração como prova do backend.
3. Verificar FINANCE sem controles de escrita e ausência de overflow em 390 px.
4. Capturar desktop/mobile quando necessário e revisar hierarquia, loading, erro, vazio e foco.

**Verificação:** spec de Obras e suíte E2E completa.

## Tarefa 8: Fechamento e documentação

1. Rodar server tests/build, client tests/lint/build, E2E completo, migration limpa e `git diff --check`.
2. Rodar `npx impeccable detect --json` nos arquivos de UI alterados.
3. Atualizar wiki com decisões, migration e evidências, atualizar `wiki/index.md` e adicionar o log da sessão.
4. Commitar a branch. Deploy em Railway/Vercel só depois do gate verde; Railway deve executar `prisma migrate deploy` no start, sem seed de produção.

**Critério de saída:** todos os testes e builds verdes, isolamento e papéis cobertos, tela legível em desktop/mobile e documentação atualizada.
