# Spec: Página Pública de Orçamento + Reorganização de Botões

**Data:** 2026-05-21  
**Status:** Aprovado

---

## Contexto

A tela de detalhe de orçamento (`QuoteDetailPage`) apresenta dois problemas:

1. O botão "Enviar pelo WhatsApp" envia apenas uma mensagem de texto genérica, sem link utilizável pelo cliente.
2. Até 9 botões num único bloco flat sem hierarquia visual, misturando transições de status com ações sobre o documento.

---

## Funcionalidade 1 — Página Pública do Orçamento

### Objetivo

Gerar uma URL pública e não autenticada para que o cliente visualize o orçamento e possa aceitá-lo de forma simples, sem necessidade de login.

### Modelo de dados

```prisma
model Quote {
  // campo novo
  publicToken  String?  @unique
}
```

- Gerado com `nanoid()` no primeiro compartilhamento (não na criação do orçamento).
- Imutável após gerado — sempre aponta para o mesmo orçamento.

### Novo status: `CLIENT_ACCEPTED`

O aceite pelo cliente não cria uma Venda (sem dados de pagamento). É um status intermediário que sinaliza ao admin que o cliente confirmou, aguardando formalização.

Fluxo completo de status:

```
DRAFT → PENDING_REVIEW → CLIENT_ACCEPTED → ACCEPTED (admin formaliza com pagamento)
                       ↘ REJECTED / NO_RESPONSE / EXPIRED
```

No painel admin, `CLIENT_ACCEPTED` aparece com badge de destaque — indica ação pendente.

### API pública (sem autenticação)

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/api/public/quotes/:token` | Retorna dados do orçamento (sem margem, sem custo base) |
| `POST` | `/api/public/quotes/:token/accept` | Muda status para `CLIENT_ACCEPTED` |

Dados **omitidos** da resposta pública:
- `materialCost`, `laborCost` por item
- Seção "Margem do Orçamento"
- Informações internas da organização

### Rota pública no frontend

`/p/quotes/:token` — fora do layout autenticado.

Conteúdo da página:
- Nome do cliente, nº do orçamento, data de criação
- Versão ativa: itens/seções, subtotais, total
- Cláusulas (se houver)
- Botão "Aceitar este orçamento" (verde, proeminente)
- Se status já for `CLIENT_ACCEPTED` ou `ACCEPTED`: exibe mensagem de confirmação no lugar do botão ("Orçamento aceito em [data]")
- Se status for `REJECTED` ou `EXPIRED`: exibe mensagem informativa sem botão

### Geração do token (endpoint de compartilhamento)

`POST /api/quotes/:id/share` — cria o `publicToken` se não existir, retorna a URL pública.

Chamado pelo frontend no momento do clique em compartilhar.

---

## Funcionalidade 2 — Botão WhatsApp

### Com WhatsApp cadastrado no cliente

- Label: **"Enviar pelo WhatsApp"**
- Comportamento: chama `/api/quotes/:id/share`, abre `wa.me/[ddi+numero]?text=[mensagem+link]`
- Mensagem: `"Olá [Nome], seu orçamento nº [X] está disponível: [link]"`

### Sem WhatsApp cadastrado

- Label: **"Copiar link do orçamento"**
- Comportamento: chama `/api/quotes/:id/share`, copia a URL pública para o clipboard
- Exibe toast: "Link copiado! Cole onde quiser."

---

## Funcionalidade 3 — Reorganização dos Botões

### Antes

Um único bloco flex com até 9 botões misturados (status + ações), sem hierarquia.

### Depois: duas zonas visuais

#### Zona 1 — Transições de status

Posição: logo abaixo do badge de status ("Em Análise").  
Visível apenas para `ADMIN` com `canChangeStatus`.  
Label prefixo estático: `"Marcar como:"` em texto secundário.

Botões (ghost/outline, tamanho menor):

| Botão | Status alvo | Cor |
|-------|-------------|-----|
| Em Análise | `PENDING_REVIEW` | warning |
| Vencido | `EXPIRED` | laranja |
| Sem Retorno | `NO_RESPONSE` | neutro |
| Rejeitar | `REJECTED` | danger |

Regra: ocultar o botão do status atual do orçamento.

#### Zona 2 — Ações do documento

Separada da Zona 1 por `margin-top` e linha divisória fina.

Ordem e peso visual:

```
[ Aceitar ]   [ + Nova Versão ]   |   [ Baixar PDF ]   [ Enviar/Copiar WhatsApp ]   [ Duplicar ]
  primário      outline azul           secundário            secundário               secundário
```

- **Aceitar**: botão primário verde; abre `AcceptQuoteModal` (fluxo existente, sem mudança)
- **+ Nova Versão**: link-botão outline azul
- Separador visual entre ações principais e utilitárias
- **Baixar PDF, WhatsApp/Copiar link, Duplicar**: botões secundários neutros

---

## Arquivos afetados

| Arquivo | Mudança |
|---------|---------|
| `prisma/schema.prisma` | Adicionar `publicToken` em `Quote`; adicionar `CLIENT_ACCEPTED` ao enum de status |
| `server/src/features/quotes/quotes.routes.ts` | Novo endpoint `POST /quotes/:id/share` |
| `server/src/features/quotes/quotes.service.ts` | Lógica de geração de token; aceite público |
| `server/src/features/public/` | Nova feature: controller + routes para rotas públicas |
| `client/src/features/quotes/QuoteDetailPage.tsx` | Reorganizar botões em Zona 1 e Zona 2; novo comportamento WhatsApp |
| `client/src/features/quotes/statusLabels.ts` | Adicionar `CLIENT_ACCEPTED` |
| `client/src/pages/public/PublicQuotePage.tsx` | Nova página pública (novo arquivo) |
| `client/src/router.tsx` | Registrar rota `/p/quotes/:token` fora do layout autenticado |

---

## Fora de escopo

- Notificação push/email para o admin quando cliente aceita (pode ser adicionado depois)
- Expiração do token
- Múltiplos tokens por orçamento
- Edição pelo cliente
