# Cantrus Fase 5A: arquivos, fotos e diário da obra

**Data:** 2026-09-04
**Status:** Aprovado pelo comando de continuidade do PRD
**Escopo:** primeiro incremento vertical da Fase 5

## Objetivo

Dar à equipe um lugar confiável para guardar evidências da execução e registrar o que aconteceu em cada visita ou decisão, sem depender de WhatsApp, papel ou links públicos.

## Escopo desta entrega

- arquivos por obra, com categorias `CONTRACT`, `PROJECT`, `RECEIPT`, `PHOTO`, `INVOICE` e `OTHER`;
- metadados de nome original, tamanho, tipo, descrição, autor e data;
- fotos de obra exibidas em galeria compacta;
- diário com texto, data informada pelo usuário, autor e fotos opcionais;
- busca e filtro por categoria nos arquivos;
- limite de 10 MB por arquivo e formatos explícitos;
- armazenamento Cloudinary com tipo `authenticated`, sem URL pública persistida;
- URLs temporárias protegidas apenas depois da autorização da organização;
- auditoria de upload, exclusão e criação de diário;
- leitura para `ADMIN`, `SALES` e `FINANCE`, mutação para `ADMIN` e `SALES`;
- layout inline no detalhe da obra, responsivo em 390 px;
- relatório PDF da obra e filtros avançados ficam para o próximo incremento da Fase 5.

## Decisões de domínio e segurança

`WorkFile` e `WorkDiaryEntry` têm `organizationId` próprio, além de `workId`. O servidor exige os dois vínculos em cada consulta e mutação, retornando `404` para IDs de outra organização.

Arquivos gerais entram por `POST /works/:id/files`. O diário aceita `body`, `happenedAt` e até dez fotos em `POST /works/:id/diary`; cada foto recebe um `WorkFile` vinculado ao diário. O arquivo original não é exposto diretamente: a API monta uma URL temporária autenticada para cada resposta autorizada.

Em falha depois do upload externo, o servidor tenta remover o asset no Cloudinary e retorna erro sem persistir uma linha parcial. A exclusão lógica não é usada porque a primeira entrega precisa permitir substituir evidências incorretas, mas a operação é auditada e remove o asset remoto.

## Contratos HTTP

- `GET /works/:id/files?category=&search=`: lista arquivos da obra, com `downloadUrl` temporária;
- `POST /works/:id/files`: multipart `file`, `category`, `description`;
- `DELETE /works/:id/files/:fileId`: remove arquivo pendente e seu asset;
- `GET /works/:id/diary`: lista entradas mais recentes, com autor, fotos e URLs protegidas;
- `POST /works/:id/diary`: multipart `body`, `happenedAt`, `photos[]`;
- `GET /works/:id`: passa a incluir `files` e `diaryEntries`, preservando o contrato existente.

Erros de validação usam `400` com códigos estáveis: `FILE_REQUIRED`, `FILE_TYPE_INVALID`, `FILE_TOO_LARGE`, `INVALID_CATEGORY`, `DIARY_BODY_REQUIRED` e `INVALID_DIARY_DATE`. Leitura cross-tenant usa `404`; mutação sem papel usa o guard de autorização existente.

## Direção de interface

A cena de uso é um gestor no escritório improvisado do canteiro, com luz irregular, conexão móvel e pouco tempo para localizar uma foto ou comprovar uma decisão. A tela permanece clara e densa, mas não vira um mural de cards: a linha do diário é uma timeline e os arquivos são uma lista com miniaturas somente para imagens.

- ações de upload e diário ficam inline, próximas do conteúdo;
- o filtro de categoria fica ao lado da busca, sem modal;
- o autor e a data aparecem sempre junto do registro;
- erro de formato/tamanho aparece na própria área do formulário;
- FINANCE vê arquivos, fotos e diário, mas não vê controles de escrita;
- texto e ícone acompanham a cor em tipos e estados;
- foco visível, `label` associado e input de arquivo com descrição clara.

## Critérios de aceite

1. Um usuário não acessa, baixa, lista ou exclui arquivo de outra organização alterando IDs.
2. Formatos não permitidos, arquivo ausente e arquivo acima de 10 MB são rejeitados com mensagens claras.
3. Arquivos aparecem na obra por categoria, busca, nome, descrição, autor e data.
4. Diário mantém corpo, data informada, autoria e fotos relacionadas.
5. URL de download só é gerada depois da checagem de organização e expira.
6. ADMIN/SALES conseguem criar e excluir; FINANCE consegue consultar sem controles de mutação.
7. A tela funciona em desktop e 390 px sem overflow horizontal.
8. Migration, testes de integração, lint, build e E2E passam.
