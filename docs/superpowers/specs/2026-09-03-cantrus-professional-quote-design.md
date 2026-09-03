# Cantrus PR5 — Orçamento Profissional e Aprovação Pública

**Status:** aprovado para implementação em 2026-09-03  
**Origem:** Fase 2 do PRD_CANTRUS_V0.1.md  
**Base:** PR4 `9cd1916`

## Objetivo

Fechar o ciclo comercial do orçamento: o vendedor congela e compartilha uma versão profissional, o cliente visualiza a mesma versão por link sem login, e pode aceitar ou recusar. Cada transição precisa ser segura, rastreável, idempotente e bloqueada quando o orçamento estiver expirado ou cancelado.

## Decisões de produto

- `PENDING_REVIEW` representa rascunho/revisão interna.
- `SENT` representa uma proposta enviada, mas ainda não aberta.
- `VIEWED` representa uma proposta aberta ao menos uma vez.
- `CLIENT_ACCEPTED` representa aceite pelo cliente no link público; `ACCEPTED` continua sendo a confirmação interna que cria a venda e movimenta estoque.
- `REJECTED` representa recusa pública ou alteração administrativa equivalente.
- `EXPIRED` é aplicado quando a validade passou antes de uma decisão; `CANCELLED` é encerramento administrativo. Ambos bloqueiam aceite e recusa.
- A proposta enviada é a versão exata ligada ao registro do link público. Criar uma versão nova invalida o link anterior e devolve o orçamento para `PENDING_REVIEW`; a versão anterior continua preservada no histórico.
- Um aceite ou recusa repetido para a mesma versão produz o mesmo resultado lógico sem criar segunda decisão. Uma decisão oposta depois da primeira retorna conflito.
- A identificação registrada é técnica, não assinatura eletrônica: data, versão, origem pública, endereço IP e user-agent ficam disponíveis apenas para a empresa autenticada.
- O cliente não recebe `organizationId`, token, IP, user-agent ou outros campos internos.

## Arquitetura

### Persistência

Adicionar ao schema:

- `QuoteStatus.SENT`, `QuoteStatus.VIEWED` e `QuoteStatus.CANCELLED`.
- `QuotePublicLink`, que guarda `tokenHash`, orçamento, versão congelada, data de envio, primeira/última visualização e revogação. O token puro continua somente no campo corrente `Quote.publicToken` para compatibilidade com o contrato existente e não é exposto no payload público.
- `QuoteDecision`, que guarda uma decisão por orçamento/versão, tipo (`ACCEPTED` ou `REJECTED`), motivo, data, IP, user-agent e origem (`PUBLIC_LINK`).
- Relações nomeadas em `Quote`, `QuoteVersion` e `QuoteDecision`; índices para consulta por hash, orçamento e data.

Tokens novos usam `crypto.randomBytes(32).toString('base64url')`; somente o SHA-256 é persistido em `QuotePublicLink.tokenHash`. Registros legados que ainda possuem apenas `Quote.publicToken` são convertidos de forma lazy na primeira operação compatível.

### Fluxo autenticado

`POST /quotes/:id/share` exige ADMIN ou SALES e orçamento ativo com versão ativa. Retorna o mesmo token quando o link corrente aponta para a mesma versão e está em `SENT`/`VIEWED`. Em novo envio, revoga links anteriores, cria token/hash para a versão ativa e atualiza o status para `SENT` de forma transacional. Estados finais (`ACCEPTED`, `CLIENT_ACCEPTED`, `CANCELLED`, `EXPIRED`) não podem ser compartilhados.

Criar uma nova versão revoga o link público corrente e retorna o orçamento a `PENDING_REVIEW`. Cancelar pelo endpoint administrativo mantém o link corrente somente para consulta, registra o estado de encerramento e bloqueia aceite/recusa; links já conhecidos podem exibir essa mensagem, mas nunca aceitar ou recusar.

### Fluxo público

- `GET /public/quotes/:token` resolve pelo hash, registra a primeira/última visualização e muda `SENT` para `VIEWED`. A resposta usa a versão do link, não necessariamente `activeVersion`.
- `POST /public/quotes/:token/accept` valida link atual, orçamento ativo, status `SENT`/`VIEWED`, versão existente e validade. A transação condicional registra `CLIENT_ACCEPTED` e uma decisão.
- `POST /public/quotes/:token/reject` recebe `{ reason?: string }`, valida limite de 1000 caracteres e registra `REJECTED` e a decisão.
- Aceite/recusa concorrente só pode concluir uma decisão por versão. Repetição da mesma decisão é idempotente; decisão oposta retorna `409 DECISION_ALREADY_RECORDED`.
- Link desconhecido, revogado ou orçamento removido retorna `404` sem revelar se um token parcial existiu.
- Link público aplica rate limit separado para leitura e ações, com resposta JSON `429 RATE_LIMITED`.

### PDF e interface pública

O PDF continua sendo gerado no cliente com jsPDF, mas recebe um adaptador de dados compartilhado para aceitar tanto o shape autenticado quanto o snapshot público. O download aparece na página pública e usa a versão congelada do link.

A página pública segue o registro product do Cantrus: superfície clara em estratégia restrained, alto contraste, tipografia de sistema/Inter, valores como primeira classe e layout documental sem grade ornamental. A cena de design é: “um cliente abre o orçamento no celular, no intervalo de uma visita à obra, sob luz forte e com pouco tempo para decidir”. A hierarquia será cabeçalho da empresa, contexto do cliente, total/validade, itens por seção, cláusulas e ações de decisão. Aceite e recusa serão ações inline, com confirmação clara, loading, sucesso, conflito, expirado e cancelado.

## Contratos e erros

| Código | HTTP | Situação |
| --- | ---: | --- |
| `NO_ACTIVE_VERSION` | 400 | Compartilhamento ou decisão sem versão |
| `QUOTE_NOT_SHAREABLE` | 409 | Estado final ou cancelado |
| `QUOTE_EXPIRED` | 409 | Validade encerrada |
| `QUOTE_CANCELLED` | 409 | Proposta cancelada |
| `DECISION_ALREADY_RECORDED` | 409 | Decisão oposta já registrada |
| `INVALID_REJECTION_REASON` | 400 | Motivo acima de 1000 caracteres |
| `RATE_LIMITED` | 429 | Limite do link público excedido |

## Segurança e privacidade

- Nenhum token, IP ou user-agent entra em logs da aplicação.
- O endpoint público seleciona explicitamente apenas os campos necessários para exibição.
- Comparação usa hash do token e consultas por igualdade; tokens não são aceitos vazios ou excessivamente longos.
- Rate limit cobre leitura e mutações públicas.
- Aceite/recusa usam transação e condição de status para suportar duplo clique e concorrência.
- A migration deve ser reproduzível em banco limpo e não pode remover dados existentes.

## Verificação

- Testes de rota do servidor para envio, snapshot de versão, visualização, aceite, recusa, expiração, cancelamento, token inválido, concorrência lógica, idempotência e rate limit.
- Testes unitários para hash/geração de token, validade, transições e normalização do motivo.
- Testes do cliente para todos os estados da página pública, ações e download.
- E2E em banco PostgreSQL limpo: criar orçamento, compartilhar, abrir link em viewport móvel, baixar PDF, recusar e repetir; repetir com aceite, expiração e cancelamento.
- Build, lint, suíte completa, migration status e `git diff --check`.
