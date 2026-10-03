# Pix estático e portal do cliente — design

Data: 02/10/2026 · Estado: aprovado em conversa, aguardando revisão da spec escrita.

## 1. Objetivo

Duas funcionalidades de custo zero para o MVP:

1. **Pix estático por recebível**: gerar QR Code e copia-e-cola (BR Code do Banco Central) para entrada/à vista e parcelas em aberto, sem integração com banco ou PSP. A baixa continua manual pelo financeiro.
2. **Portal do cliente da obra**: link público revogável onde o cliente acompanha etapas, registros de diário e documentos publicados explicitamente, aditivos e pagamentos com Pix.

Sucesso: o financeiro manda um Pix correto em menos de 30 segundos; o cliente acompanha a obra sem pedir atualização por WhatsApp; nenhum dado interno (custo, margem, fornecedor, notas) chega ao cliente.

## 2. Decisões tomadas

| Tema | Decisão |
|---|---|
| Conciliação | Nenhuma. Financeiro confere o banco e registra o recebimento no modal existente. |
| Visibilidade do diário | Item a item, desligado por padrão. Fotos do registro seguem o registro. |
| Onde o Pix aparece | Portal do cliente, botão "Pix" nos recebíveis do financeiro, PDF da venda. |
| Link do portal | Tabela própria `WorkPortalLink` com token aleatório e hash persistido. |
| Montagem do BR Code | Somente no servidor (`server/src/lib/pix.ts`). Client só desenha o QR. |

## 3. Pix estático

### 3.1 Configuração da organização

Novos campos opcionais em `Organization`:

- `pixKeyType`: enum `PixKeyType` = `CPF | CNPJ | EMAIL | PHONE | EVP`.
- `pixKey`: String, normalizada.
- `pixMerchantName`: String, até 25 caracteres após remover acentos.
- `pixMerchantCity`: String, até 15 caracteres após remover acentos.

Edição somente por ADMIN via `PATCH /organizations/current/settings` (rota existente). `GET /organizations/current` passa a devolver os quatro campos.

Normalização e validação (servidor, função `normalizePixKey(type, raw)`):

- CPF/CNPJ: somente dígitos; dígitos verificadores válidos (reaproveitar regra de `taxId`).
- PHONE: `+55` + DDD + número, 12–13 dígitos após `+`; aceita entrada com máscara.
- EMAIL: minúsculo, formato válido, até 77 caracteres.
- EVP: UUID v4 minúsculo com hífens.
- Os quatro campos são obrigatórios em conjunto; salvar um sem os outros retorna 400. Enviar todos `null` remove a configuração.

Tela de configurações: seção "Recebimento por Pix" com tipo, chave, nome e cidade; prévia "O cliente vai ver: NOME · CIDADE"; aviso fixo "Confira a chave. Pagamento feito em chave errada não volta."

### 3.2 Montagem do payload

`buildPixPayload({ key, merchantName, merchantCity, amountCents, txid }): string` — função pura.

Campos EMV na ordem: `00`=`01`; `26` com `00`=`br.gov.bcb.pix` e `01`=chave; `52`=`0000`; `53`=`986`; `54`=valor com ponto e duas casas; `58`=`BR`; `59`=nome; `60`=cidade; `62` com `05`=txid; `63`=CRC16-CCITT-FALSE (polinômio 0x1021, inicial 0xFFFF) em hexadecimal maiúsculo de 4 dígitos.

Regras:

- Nome e cidade: remove acentos (NFD), mantém `A-Z a-z 0-9` e espaço, corta no limite.
- txid: id do recebível (venda ou parcela), somente alfanumérico, até 25 caracteres.
- `amountCents <= 0` lança erro; quem chama trata antes.

### 3.3 Valor cobrado

Sempre o **saldo em aberto** (`remainingAmount`) calculado como em `getReceivables`: para `kind = SALE`, entrada (com parcelas) ou total (à vista) menos pagamentos sem parcela; para `kind = INSTALLMENT`, `amount − paidAmount`. Extrair esse cálculo para uma função compartilhada em `finance.service.ts` usada pelos recebíveis, pelo endpoint de Pix e pelo portal.

### 3.4 Endpoints

- `GET /finance/receivables/:kind/:id/pix` (ADMIN, FINANCE), `kind ∈ {sale, installment}`.
  - 404 se recebível não pertence à organização.
  - 409 `PIX_NOT_CONFIGURED` se organização sem chave.
  - 409 `NOTHING_TO_PAY` se saldo zero.
  - 200 `{ payload, amount, dueDate, merchantName, merchantCity, clientName, description }`.
- `GET /quotes/:id/pix` (ADMIN, SALES — mesmos papéis que já leem orçamentos), para o PDF da venda.
  - 404 se orçamento não pertence à organização ou não tem venda.
  - 200 `{ configured: boolean, items: [{ kind, id, label, dueDate, remainingAmount, payload }] }`, somente recebíveis com saldo > 0; `items` vazio quando `configured = false`.

### 3.5 Interface

- **Financeiro (recebíveis)**: botão "Pix" em linhas com saldo > 0. Abre modal com QR (pacote `qrcode`, `toDataURL`), copia-e-cola em campo somente leitura, "Copiar" e "Mandar no WhatsApp" (`https://wa.me/?text=` com mensagem: empresa, descrição, valor, vencimento, copia-e-cola). Sem chave: botão desativado com dica "Cadastre a chave Pix em Configurações".
- **PDF da venda** (`QuotePDF.ts`, apenas quando há venda registrada): a tabela de pagamento ganha o copia-e-cola de cada recebível em aberto e o QR do próximo a vencer. Os payloads vêm de `GET /quotes/:id/pix` (seção 3.4). Se a chamada falhar ou não houver chave, o PDF sai sem Pix, como hoje.
- **Modal de recebimento**: sem mudança; PIX já é o método padrão.

## 4. Portal do cliente

### 4.1 Dados

```prisma
model WorkPortalLink {
  id              String    @id @default(cuid())
  workId          String
  work            Work      @relation(fields: [workId], references: [id], onDelete: Cascade)
  tokenHash       String    @unique
  showFinancial   Boolean   @default(true)
  createdByUserId String?
  lastViewedAt    DateTime?
  revokedAt       DateTime?
  createdAt       DateTime  @default(now())

  @@index([workId, revokedAt])
}
```

- `WorkDiaryEntry.clientVisible Boolean @default(false)`.
- `WorkFile.clientVisible Boolean @default(false)`. Fotos anexadas a um registro do diário aparecem quando o registro é visível, independentemente do próprio campo.
- Token: 32 bytes de `crypto.randomBytes`, base64url. Persistir somente `sha256(token)`. No máximo um link ativo (`revokedAt = null`) por obra; criar um novo revoga os anteriores na mesma transação.

### 4.2 Endpoints internos

| Método e rota | Papéis | Efeito |
|---|---|---|
| `GET /works/:id/portal` | ADMIN, SALES, FINANCE | `{ active, showFinancial, createdAt, lastViewedAt }` ou `{ active: false }` |
| `POST /works/:id/portal` | ADMIN, SALES | Gera/regenera; devolve `{ token }` uma única vez (client monta `/acompanhar/{token}`, como nos aditivos) |
| `PATCH /works/:id/portal` | ADMIN, SALES | `{ showFinancial }` no link ativo; 404 se não há link |
| `DELETE /works/:id/portal` | ADMIN, SALES | Revoga; idempotente |
| `PATCH /works/:id/diary/:entryId` | ADMIN, SALES | `{ clientVisible }` |
| `PATCH /works/:id/files/:fileId` | ADMIN, SALES | `{ clientVisible }` |

Todos filtram por `organizationId` da sessão; recurso de outra organização retorna 404. Gerar, regenerar, revogar e alterar `showFinancial` registram `AuditEvent`.

### 4.3 Endpoint público

`GET /public/work-portal/:token` no `publicRouter`, com `publicReadRateLimit` e `Cache-Control: private, no-store` (já aplicados ao router).

- Token desconhecido, revogado, obra `CANCELLED` ou organização inativa: 404 `{ code: 'PORTAL_NOT_FOUND' }`, sem nome de obra ou empresa.
- Atualiza `lastViewedAt`.
- Resposta montada por allowlist explícita (nunca espalhar o objeto Prisma):

```ts
{
  organization: { name, logoUrl, phone, email },
  work: { name, address, status, plannedStartAt, plannedEndAt },
  progress: { completedStages, totalStages, percent },
  stages: [{ name, status, dueDate, completedAt }],
  diary: [{ id, happenedAt, body, photos: [{ url, name }] }],  // 50 mais recentes visíveis
  documents: [{ url, name, category, createdAt }],             // WorkFile.clientVisible sem diaryEntryId
  changeOrders: [{ title, amount, additionalDays, status, decidedAt }], // SHARED, ACCEPTED, REJECTED
  payments: null | [{ kind, label, dueDate, amount, remainingAmount, status, pix: { payload } | null }]
}
```

- URLs de arquivo pela rota existente `/public/work-files/:token` com `createWorkFileToken`.
- `payments` é `null` quando `showFinancial = false` ou a obra não tem venda. `pix` é `null` sem chave configurada ou com saldo zero.
- Proibido na resposta: custos, linhas de orçamento, margem, fornecedor, `WorkNote`, usuários (autor, responsável), registros/arquivos não visíveis, ids de cliente, CPF/CNPJ do cliente.

### 4.4 Interface interna

- **Detalhe da obra**: card "Portal do cliente".
  - Sem link: texto curto e botão "Gerar link".
  - Com link: "Ativo desde …", "Visto pelo cliente em …" (ou "Ainda não acessado"), botões "Gerar novo link", "Revogar"; chave "Mostrar pagamentos".
  - Logo após gerar: URL visível, "Copiar" e "Mandar no WhatsApp". Depois de sair da tela a URL não é recuperável; para compartilhar de novo, gerar outro link (o card explica isso).
  - Contador "N registros e M documentos visíveis ao cliente".
- **Diário e arquivos**: botão-ícone de olho por item com rótulo acessível "Visível ao cliente" / "Oculto do cliente"; alternância imediata, sem confirmação, com atualização otimista e reversão em erro.

### 4.5 Página pública

Rota client `/acompanhar/$token`, componente `PublicWorkPortalPage` em `client/src/pages/public/`, usando `publicApi`.

Ordem: cabeçalho da empresa (logo, nome, contato) → nome e endereço da obra, status, datas → barra de progresso com percentual em texto → etapas → linha do tempo do diário com fotos (abre em tela cheia, navegável por teclado, `Esc` fecha) → documentos → aditivos → pagamentos com QR e "Copiar código Pix".

Estados: carregando; link inválido ("Este link não está mais ativo. Peça um novo para a empresa responsável."); obra sem itens publicados ("A empresa ainda não publicou atualizações."); sem chave Pix ("Combine o pagamento com {empresa}"). Layout funcional em 390 px, foco visível, status sempre em texto além de cor, sem scripts de terceiros.

## 5. Migração

Uma migração aditiva: enum `PixKeyType`, quatro colunas opcionais em `Organization`, tabela `WorkPortalLink`, coluna `clientVisible` com padrão `false` em `WorkDiaryEntry` e `WorkFile`. Sem backfill. Nada existente fica visível sem ação explícita.

## 6. Testes

**Servidor, unitários**
- `buildPixPayload`: payload de exemplo conhecido com CRC esperado; valor com centavos; nome/cidade com acento e acima do limite; txid com caracteres inválidos; valor zero lança erro.
- `crc16`: vetor conhecido (`"123456789"` → `29B1`).
- `normalizePixKey`: casos válidos e inválidos de cada tipo.
- Token do portal: hash determinístico; token diferente não casa.

**Servidor, integração**
- Configuração Pix: somente ADMIN; campos parciais rejeitados; remoção com `null`.
- `GET /finance/receivables/:kind/:id/pix`: saldo após pagamento parcial; `NOTHING_TO_PAY`; `PIX_NOT_CONFIGURED`; recebível de outra organização 404; SALES 403.
- Portal: gerar, regenerar (link antigo 404), revogar (404), `showFinancial` falso sem `payments`, obra de outra organização 404, FINANCE não gera link.
- Vazamento: resposta pública serializada não contém valores/descrições de custos, linhas de orçamento, nomes de fornecedor, texto de notas, registros não visíveis, e-mail de usuário.
- `lastViewedAt` atualizado na leitura pública.

**Client**
- Modal Pix: renderiza QR e copia payload; botão desativado sem chave.
- Card do portal: estados sem link, recém-gerado, ativo.
- Alternância de visibilidade com reversão em erro.
- Página pública: dados completos, link inválido, sem atualizações, sem Pix.

**E2E (Playwright, desktop e 390 px)**
Configurar chave Pix → abrir Pix de uma parcela no financeiro → marcar registro do diário como visível → gerar link do portal → abrir página pública, ver foto, etapas e copia-e-cola → revogar → página pública mostra link inativo.

**Manual**
Escanear QR com app bancário real usando chave de teste; parar na tela de confirmação e conferir nome, cidade e valor.

## 7. Fora do escopo

Confirmação automática de pagamento, conciliação por extrato, Pix com vencimento/juros/multa (cobv), notificação automática ao cliente, resumo semanal, comentários ou aprovações do cliente dentro do portal, múltiplos links simultâneos por obra, expiração automática do link.
