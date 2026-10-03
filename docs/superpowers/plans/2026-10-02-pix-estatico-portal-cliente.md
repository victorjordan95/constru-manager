# Pix estático e portal do cliente — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gerar Pix estático (BR Code) para recebíveis em aberto e publicar um portal público, revogável, de acompanhamento da obra para o cliente.

**Architecture:** Função pura `buildPixPayload` no servidor; payload entregue por endpoints autenticados (financeiro, orçamento) e pelo portal público. Portal = tabela `WorkPortalLink` com hash de token, flags `clientVisible` em diário/arquivos e resposta pública montada por allowlist. Client só desenha QR (`qrcode`) e páginas.

**Tech Stack:** Express 5 + Prisma + Zod + Jest/Supertest (server); React 19 + Vite + TanStack Router/Query + Vitest + jsPDF (client); Playwright (e2e).

**Spec:** `docs/superpowers/specs/2026-10-02-pix-estatico-portal-cliente-design.md`

## Global Constraints

- Valores em centavos inteiros (`Int`). Nunca usar float para dinheiro, exceto ao formatar o campo `54` do BR Code.
- Toda consulta interna filtra por `organizationId` da sessão; recurso de outra organização → 404.
- Rotas públicas ficam no `publicRouter` (já aplica `Cache-Control: private, no-store`) e usam `publicReadRateLimit`.
- Token do portal: `randomBytes(32).toString('base64url')`; persistir só `sha256` hex. Mesmo padrão de `work-commercial.service.ts:32,306`.
- Resposta pública montada campo a campo. Nunca espalhar (`...`) objeto Prisma.
- Copy em português do Brasil; datas exibidas `dd/mm/aaaa`; status sempre em texto além de cor.
- Migrações somente aditivas; `clientVisible` padrão `false`.
- Sem serviço externo novo. Única dependência nova: `qrcode` + `@types/qrcode` no client.
- Comandos de teste do servidor exigem Postgres de teste: `npm run test:db:start` na raiz (porta 5433, `DATABASE_URL` padrão em `server/jest.setup.ts`).

## Review Focus

1. Organização que configura Pix e depois apaga só um campo (ex.: envia `pixKey: ""`): deve virar 400, nunca salvar configuração parcial que gere QR inválido.
2. Parcela parcialmente paga: Pix tem que cobrar o saldo, não o valor original — teste em Task 3.
3. Foto de registro **não** visível que também foi marcada `clientVisible` como arquivo avulso: não pode aparecer em `documents` (documentos só incluem arquivos sem `diaryEntryId`) — teste em Task 5.
4. Link regenerado duas vezes em paralelo: no fim deve existir exatamente um link ativo — teste em Task 5.
5. Obra `CANCELLED` com link ativo: público deve devolver 404 — teste em Task 5.

---

## File Structure

**Server**
- Create `server/src/lib/pix.ts` — `crc16`, `sanitizePixText`, `buildPixPayload`, `normalizePixKey`, tipos.
- Create `server/src/lib/pix.test.ts`.
- Modify `server/src/prisma/schema.prisma` — enum `PixKeyType`, campos Pix em `Organization`, `WorkPortalLink`, `clientVisible`.
- Create migrations `server/src/prisma/migrations/20261002100000_org_pix_settings/` e `20261002110000_work_client_portal/`.
- Modify `server/src/features/organizations/organizations.controller.ts` e `organizations.service.ts` — campos Pix.
- Create `server/src/features/organizations/organizations.pix.integration.test.ts`.
- Modify `server/src/features/finance/finance.service.ts` — extrair `buildSaleReceivables`; criar `getReceivablePix`, `getSaleOpenPix`.
- Modify `server/src/features/finance/finance.controller.ts`, `finance.routes.ts` — rota Pix.
- Modify `server/src/features/quotes/quotes.routes.ts` + controller — `GET /quotes/:id/pix`.
- Create `server/src/features/finance/finance.pix.integration.test.ts`.
- Create `server/src/features/works/work-portal.service.ts` — link, visibilidade, leitura pública.
- Create `server/src/features/works/work-portal.routes.ts` — rotas internas.
- Modify `server/src/features/works/works.routes.ts` — montar rotas do portal.
- Modify `server/src/features/works/works.service.ts` — `clientVisible` nas respostas de arquivo/diário.
- Modify `server/src/features/public/public.routes.ts`, `public.controller.ts` — rota pública.
- Create `server/src/features/works/work-portal.integration.test.ts`.

**Client**
- Create `client/src/lib/pix.ts` — `pixQrDataUrl`, `pixWhatsAppUrl`; `client/src/lib/pix.test.ts`.
- Create `client/src/components/PixDialog.tsx`.
- Modify `client/src/features/organizations/{types.ts,OrganizationSettingsPage.tsx}`.
- Modify `client/src/features/finance/{api.ts,FinanceDashboardPage.tsx}`.
- Modify `client/src/features/quotes/{QuotePDF.ts,QuoteDetailPage.tsx,api.ts}`.
- Create `client/src/features/works/portal.ts` (api + hooks + helpers), `portal.test.ts`, `WorkPortalCard.tsx`.
- Modify `client/src/features/works/{types.ts,api.ts,hooks.ts,WorkDetailPage.tsx,works.css}`.
- Create `client/src/pages/public/PublicWorkPortalPage.tsx`, `client/src/pages/public/public-work-portal.css`.
- Modify `client/src/router/index.tsx`.

**E2E**
- Create `e2e/specs/work-portal.spec.ts`.

---

### Task 1: Biblioteca Pix (BR Code)

**Files:**
- Create: `server/src/lib/pix.ts`
- Test: `server/src/lib/pix.test.ts`

**Interfaces:**
- Produces:
  - `type PixKeyType = 'CPF' | 'CNPJ' | 'EMAIL' | 'PHONE' | 'EVP'`
  - `crc16(input: string): string` — 4 hex maiúsculos.
  - `sanitizePixText(value: string, max: number): string`
  - `buildPixPayload(input: { key: string; merchantName: string; merchantCity: string; amountCents?: number; txid?: string }): string` — `amountCents` omitido não emite campo 54; `amountCents <= 0` lança `Error('PIX_INVALID_AMOUNT')`; `txid` omitido vira `***`.
  - `normalizePixKey(type: PixKeyType, raw: string): string | null` — `null` se inválida.
  - `type PixConfig = { pixKeyType: PixKeyType; pixKey: string; pixMerchantName: string; pixMerchantCity: string }`
  - `pixConfigFrom(org: { pixKeyType: PixKeyType | null; pixKey: string | null; pixMerchantName: string | null; pixMerchantCity: string | null }): PixConfig | null`

- [ ] **Step 1: Write the failing test**

```ts
// server/src/lib/pix.test.ts
import { buildPixPayload, crc16, normalizePixKey, pixConfigFrom, sanitizePixText } from './pix'

describe('crc16', () => {
  it('matches CRC-16/CCITT-FALSE check value', () => {
    expect(crc16('123456789')).toBe('29B1')
  })
})

describe('buildPixPayload', () => {
  it('reproduces the Banco Central static example', () => {
    expect(buildPixPayload({ key: '123e4567-e12b-12d1-a456-426655440000', merchantName: 'Fulano de Tal', merchantCity: 'BRASILIA' }))
      .toBe('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D')
  })

  it('encodes amount with two decimals and a sanitized txid', () => {
    const payload = buildPixPayload({ key: 'contato@empresa.com', merchantName: 'Reformas São João', merchantCity: 'São Paulo', amountCents: 150007, txid: 'cm1-abc_DEF' })
    expect(payload).toContain('54071500.07')
    expect(payload).toContain('5917Reformas Sao Joao')
    expect(payload).toContain('6009Sao Paulo')
    expect(payload).toContain('62130509cm1abcDEF')
    expect(payload.slice(-4)).toBe(crc16(payload.slice(0, -4)))
  })

  it('truncates long name and city', () => {
    const payload = buildPixPayload({ key: 'a@b.co', merchantName: 'A'.repeat(40), merchantCity: 'B'.repeat(30), amountCents: 100 })
    expect(payload).toContain(`5925${'A'.repeat(25)}`)
    expect(payload).toContain(`6015${'B'.repeat(15)}`)
  })

  it('rejects zero or negative amounts', () => {
    expect(() => buildPixPayload({ key: 'a@b.co', merchantName: 'X', merchantCity: 'Y', amountCents: 0 })).toThrow('PIX_INVALID_AMOUNT')
  })
})

describe('sanitizePixText', () => {
  it('removes accents and symbols', () => {
    expect(sanitizePixText('Ação & Cia.', 25)).toBe('Acao  Cia')
  })
})

describe('normalizePixKey', () => {
  it.each([
    ['CPF', '529.982.247-25', '52998224725'],
    ['CNPJ', '11.222.333/0001-81', '11222333000181'],
    ['EMAIL', ' Contato@Empresa.COM ', 'contato@empresa.com'],
    ['PHONE', '(11) 98765-4321', '+5511987654321'],
    ['PHONE', '+55 11 3456-7890', '+551134567890'],
    ['EVP', '123E4567-E12B-12D1-A456-426655440000', '123e4567-e12b-12d1-a456-426655440000'],
  ] as const)('accepts %s %s', (type, raw, expected) => {
    expect(normalizePixKey(type, raw)).toBe(expected)
  })

  it.each([
    ['CPF', '111.111.111-11'],
    ['CPF', '529.982.247-24'],
    ['CNPJ', '11.222.333/0001-80'],
    ['EMAIL', 'sem-arroba'],
    ['EMAIL', `${'a'.repeat(70)}@exemplo.com`],
    ['PHONE', '1234'],
    ['EVP', 'not-a-uuid'],
  ] as const)('rejects %s %s', (type, raw) => {
    expect(normalizePixKey(type, raw)).toBeNull()
  })
})

describe('pixConfigFrom', () => {
  it('returns null when any field is missing', () => {
    expect(pixConfigFrom({ pixKeyType: 'EMAIL', pixKey: 'a@b.co', pixMerchantName: null, pixMerchantCity: 'X' })).toBeNull()
  })
  it('returns config when complete', () => {
    expect(pixConfigFrom({ pixKeyType: 'EMAIL', pixKey: 'a@b.co', pixMerchantName: 'N', pixMerchantCity: 'C' })).toEqual({ pixKeyType: 'EMAIL', pixKey: 'a@b.co', pixMerchantName: 'N', pixMerchantCity: 'C' })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/lib/pix.test.ts`
Expected: FAIL — `Cannot find module './pix'`.

- [ ] **Step 3: Write minimal implementation**

```ts
// server/src/lib/pix.ts
export type PixKeyType = 'CPF' | 'CNPJ' | 'EMAIL' | 'PHONE' | 'EVP'
export type PixConfig = { pixKeyType: PixKeyType; pixKey: string; pixMerchantName: string; pixMerchantCity: string }

export function crc16(input: string): string {
  let crc = 0xffff
  for (const byte of Buffer.from(input, 'utf8')) {
    crc ^= byte << 8
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function sanitizePixText(value: string, max: number): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').trim().slice(0, max)
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`

export function buildPixPayload(input: { key: string; merchantName: string; merchantCity: string; amountCents?: number; txid?: string }): string {
  if (input.amountCents !== undefined && (!Number.isInteger(input.amountCents) || input.amountCents <= 0)) throw new Error('PIX_INVALID_AMOUNT')
  const txid = input.txid === undefined ? '***' : input.txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***'
  const body = [
    field('00', '01'),
    field('26', field('00', 'br.gov.bcb.pix') + field('01', input.key)),
    field('52', '0000'),
    field('53', '986'),
    input.amountCents !== undefined ? field('54', (input.amountCents / 100).toFixed(2)) : '',
    field('58', 'BR'),
    field('59', sanitizePixText(input.merchantName, 25)),
    field('60', sanitizePixText(input.merchantCity, 15)),
    field('62', field('05', txid)),
    '6304',
  ].join('')
  return body + crc16(body)
}

function validCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false
  const check = (len: number) => {
    const sum = digits.slice(0, len).split('').reduce((acc, d, i) => acc + Number(d) * (len + 1 - i), 0)
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10])
}

function validCnpj(digits: string): boolean {
  if (!/^\d{14}$/.test(digits) || /^(\d)\1{13}$/.test(digits)) return false
  const check = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const sum = weights.reduce((acc, w, i) => acc + w * Number(digits[i]), 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  return check(12) === Number(digits[12]) && check(13) === Number(digits[13])
}

export function normalizePixKey(type: PixKeyType, raw: string): string | null {
  const value = raw.trim()
  if (type === 'CPF') { const d = value.replace(/\D/g, ''); return validCpf(d) ? d : null }
  if (type === 'CNPJ') { const d = value.replace(/\D/g, ''); return validCnpj(d) ? d : null }
  if (type === 'EMAIL') { const e = value.toLowerCase(); return e.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null }
  if (type === 'PHONE') {
    let d = value.replace(/\D/g, '')
    if (!value.startsWith('+') && (d.length === 10 || d.length === 11)) d = `55${d}`
    return /^55\d{10,11}$/.test(d) ? `+${d}` : null
  }
  const evp = value.toLowerCase()
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(evp) ? evp : null
}

export function pixConfigFrom(org: { pixKeyType: PixKeyType | null; pixKey: string | null; pixMerchantName: string | null; pixMerchantCity: string | null }): PixConfig | null {
  if (!org.pixKeyType || !org.pixKey || !org.pixMerchantName || !org.pixMerchantCity) return null
  return { pixKeyType: org.pixKeyType, pixKey: org.pixKey, pixMerchantName: org.pixMerchantName, pixMerchantCity: org.pixMerchantCity }
}
```

Note on the test `sanitizePixText('Ação & Cia.', 25)`: `&` and `.` are removed, leaving the double space between `Acao` and `Cia`; that is expected (spaces are kept, not collapsed).

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && npx jest src/lib/pix.test.ts`
Expected: PASS (all). If the Banco Central example fails, do **not** edit the expected string — it was verified (`crc16` of the prefix = `1D3D`); fix the implementation.

- [ ] **Step 5: Commit**

```bash
git add server/src/lib/pix.ts server/src/lib/pix.test.ts
git commit -m "feat(pix): add BR Code payload builder and key normalization"
```

---

### Task 2: Configuração Pix da organização (servidor)

**Files:**
- Modify: `server/src/prisma/schema.prisma` (enum novo + `Organization`)
- Create: `server/src/prisma/migrations/20261002100000_org_pix_settings/migration.sql`
- Modify: `server/src/features/organizations/organizations.controller.ts:116-154`
- Modify: `server/src/features/organizations/organizations.service.ts` (`getCurrentOrg`, `updateOrgSettings`)
- Test: `server/src/features/organizations/organizations.pix.integration.test.ts`

**Interfaces:**
- Consumes: `normalizePixKey`, `PixKeyType` (Task 1).
- Produces: `Organization.pixKeyType | pixKey | pixMerchantName | pixMerchantCity` (nullable) no Prisma; `GET /organizations/current` devolve esses 4 campos; `PATCH /organizations/current/settings` aceita `{ pix: { pixKeyType, pixKey, pixMerchantName, pixMerchantCity } | null }`.

- [ ] **Step 1: Schema + migration**

In `schema.prisma` add before `model Organization`:

```prisma
enum PixKeyType {
  CPF
  CNPJ
  EMAIL
  PHONE
  EVP
}
```

Inside `model Organization`, after `nextQuoteNumber`:

```prisma
  pixKeyType           PixKeyType?
  pixKey               String?
  pixMerchantName      String?
  pixMerchantCity      String?
```

Create `migration.sql`:

```sql
CREATE TYPE "PixKeyType" AS ENUM ('CPF', 'CNPJ', 'EMAIL', 'PHONE', 'EVP');
ALTER TABLE "Organization"
  ADD COLUMN "pixKeyType" "PixKeyType",
  ADD COLUMN "pixKey" TEXT,
  ADD COLUMN "pixMerchantName" TEXT,
  ADD COLUMN "pixMerchantCity" TEXT;
```

Run: `npm run test:db:start` (raiz), then `cd server && npx prisma migrate deploy && npx prisma generate`
Expected: migration applied, client generated.

- [ ] **Step 2: Write the failing test**

```ts
// server/src/features/organizations/organizations.pix.integration.test.ts
import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'

jest.setTimeout(30000)
let org: string, admin: string, finance: string
beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: 'Pix settings test' } })).id
  async function token(role: 'ADMIN' | 'FINANCE') {
    const user = await prisma.user.create({ data: { email: `${org}-${role}@pix.test`, passwordHash: 'unused', organizationId: org, role } })
    return signAccessToken({ userId: user.id, role, organizationId: org, subscriptionStatus: null })
  }
  admin = await token('ADMIN'); finance = await token('FINANCE')
})
afterAll(async () => {
  await prisma.user.deleteMany({ where: { organizationId: org } })
  await prisma.organization.deleteMany({ where: { id: org } })
  await prisma.$disconnect()
})
const patch = (body: object, token = admin) => request(app).patch('/organizations/current/settings').set('Authorization', `Bearer ${token}`).send(body)

it('saves a normalized Pix configuration and returns it', async () => {
  const res = await patch({ pix: { pixKeyType: 'CNPJ', pixKey: '11.222.333/0001-81', pixMerchantName: 'Reformas Ltda', pixMerchantCity: 'Campinas' } })
  expect(res.status).toBe(200)
  const current = await request(app).get('/organizations/current').set('Authorization', `Bearer ${admin}`)
  expect(current.body).toMatchObject({ pixKeyType: 'CNPJ', pixKey: '11222333000181', pixMerchantName: 'Reformas Ltda', pixMerchantCity: 'Campinas' })
})

it('rejects invalid keys and partial configuration without saving', async () => {
  expect((await patch({ pix: { pixKeyType: 'CPF', pixKey: '111.111.111-11', pixMerchantName: 'X', pixMerchantCity: 'Y' } })).body.code).toBe('INVALID_PIX_KEY')
  expect((await patch({ pix: { pixKeyType: 'EMAIL', pixKey: 'a@b.co', pixMerchantName: '', pixMerchantCity: 'Y' } })).status).toBe(400)
  expect((await patch({ pix: { pixKeyType: 'EMAIL', pixKey: '' } })).status).toBe(400)
  const stored = await prisma.organization.findUniqueOrThrow({ where: { id: org } })
  expect(stored.pixKey).toBe('11222333000181')
})

it('removes the configuration with null and blocks non-admins', async () => {
  expect((await patch({ pix: null }, finance)).status).toBe(403)
  expect((await patch({ pix: null })).status).toBe(200)
  const stored = await prisma.organization.findUniqueOrThrow({ where: { id: org } })
  expect([stored.pixKeyType, stored.pixKey, stored.pixMerchantName, stored.pixMerchantCity]).toEqual([null, null, null, null])
})
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd server && npx jest src/features/organizations/organizations.pix.integration.test.ts`
Expected: FAIL — fields missing from `/organizations/current` and `pix` ignored.

- [ ] **Step 4: Implement**

In `organizations.controller.ts`, replace the schema and extend the handler:

```ts
import { normalizePixKey } from '../../lib/pix';

const pixSchema = z.object({
  pixKeyType: z.enum(['CPF', 'CNPJ', 'EMAIL', 'PHONE', 'EVP']),
  pixKey: z.string().trim().min(1).max(120),
  pixMerchantName: z.string().trim().min(1).max(60),
  pixMerchantCity: z.string().trim().min(1).max(60),
});

const updateOrgSettingsSchema = z.object({
  name: z.string().min(1).optional(),
  address: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  nextQuoteNumber: z.number().int().min(1).optional(),
  pix: pixSchema.nullable().optional(),
});
```

In `handleUpdateOrgSettings`, after the `nextQuoteNumber` block and before `updateOrgSettings`:

```ts
    const { pix, ...rest } = parsed.data;
    let pixData: { pixKeyType: PixKeyType | null; pixKey: string | null; pixMerchantName: string | null; pixMerchantCity: string | null } | undefined;
    if (pix === null) pixData = { pixKeyType: null, pixKey: null, pixMerchantName: null, pixMerchantCity: null };
    if (pix) {
      const pixKey = normalizePixKey(pix.pixKeyType, pix.pixKey);
      if (!pixKey) { res.status(400).json({ error: 'Invalid Pix key', code: 'INVALID_PIX_KEY' }); return; }
      pixData = { pixKeyType: pix.pixKeyType, pixKey, pixMerchantName: pix.pixMerchantName, pixMerchantCity: pix.pixMerchantCity };
    }
    const org = await updateOrgSettings(organizationId, { ...rest, ...(pixData ?? {}) });
```

(import `type PixKeyType` from `'../../lib/pix'`; remove the old `updateOrgSettings(organizationId, parsed.data)` line.)

In `organizations.service.ts`:
- `getCurrentOrg` select adds `pixKeyType: true, pixKey: true, pixMerchantName: true, pixMerchantCity: true`.
- `updateOrgSettings` data type adds the four optional nullable fields (`pixKeyType?: PixKeyType | null` from `@prisma/client`, etc.) and uses the same `select` as `getCurrentOrg` so the PATCH response matches.

- [ ] **Step 5: Run test to verify it passes**

Run: `cd server && npx jest src/features/organizations`
Expected: PASS (new file and existing `organizations.routes.test.ts`).

- [ ] **Step 6: Commit**

```bash
git add server/src/prisma server/src/features/organizations
git commit -m "feat(pix): store organization Pix key settings"
```

---

### Task 3: Endpoints de Pix dos recebíveis

**Files:**
- Modify: `server/src/features/finance/finance.service.ts:715-800` (extrair cálculo)
- Modify: `server/src/features/finance/finance.controller.ts`, `finance.routes.ts`
- Modify: `server/src/features/quotes/quotes.routes.ts`, `quotes.controller.ts`
- Test: `server/src/features/finance/finance.pix.integration.test.ts`

**Interfaces:**
- Consumes: `buildPixPayload`, `pixConfigFrom` (Task 1); campos Pix (Task 2).
- Produces (exported from `finance.service.ts`):
  - `type SaleForReceivables = Prisma.SaleGetPayload<{ include: { quote: { select: { id: true; clientId: true; client: { select: { name: true } } } }; installments: true; payments: { select: { amount: true; installmentId: true } } } }>`
  - `buildSaleReceivables(sale: SaleForReceivables, now: Date): Array<{ data: ReceivableResponse; referenceDate: Date }>`
  - `type PixReceivable = { kind: 'SALE' | 'INSTALLMENT'; id: string; label: string; dueDate: string | null; remainingAmount: number; payload: string }`
  - `buildPixItems(rows: ReceivableResponse[], installmentCount: number, config: PixConfig | null): PixReceivable[]` — só saldo > 0; `[]` se `config` nulo. Labels: `SALE` → `'Entrada'` se `installmentCount > 0`, senão `'Pagamento à vista'`; `INSTALLMENT` → `'Parcela N de M'` pela ordem de vencimento.
  - `getReceivablePix(organizationId: string, kind: 'sale' | 'installment', id: string): Promise<{ error: 'NOT_FOUND' | 'PIX_NOT_CONFIGURED' | 'NOTHING_TO_PAY' } | { pix: PixReceivable & { amount: number; merchantName: string; merchantCity: string; clientName: string } }>`
  - `getQuotePix(organizationId: string, quoteId: string): Promise<{ error: 'NOT_FOUND' } | { configured: boolean; items: PixReceivable[] }>`
  - `loadSaleForReceivables(where: Prisma.SaleWhereInput): Promise<SaleForReceivables | null>`
- Routes: `GET /finance/receivables/:kind/:id/pix` (ADMIN, FINANCE); `GET /quotes/:id/pix` (ADMIN, SALES).

- [ ] **Step 1: Write the failing test**

```ts
// server/src/features/finance/finance.pix.integration.test.ts
import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'
import { crc16 } from '../../lib/pix'

jest.setTimeout(30000)
let org: string, other: string, admin: string, finance: string, sales: string, foreign: string
let quoteId: string, saleId: string, inst1: string, inst2: string
beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: 'Pix receivables', pixKeyType: 'EMAIL', pixKey: 'financeiro@empresa.com', pixMerchantName: 'Empresa Teste', pixMerchantCity: 'Campinas' } })).id
  other = (await prisma.organization.create({ data: { name: 'Pix other' } })).id
  async function token(organizationId: string, role: 'ADMIN' | 'FINANCE' | 'SALES') {
    const user = await prisma.user.create({ data: { email: `${organizationId}-${role}@pixr.test`, passwordHash: 'unused', organizationId, role } })
    return signAccessToken({ userId: user.id, role, organizationId, subscriptionStatus: null })
  }
  admin = await token(org, 'ADMIN'); finance = await token(org, 'FINANCE'); sales = await token(org, 'SALES'); foreign = await token(other, 'ADMIN')
  const client = await prisma.client.create({ data: { organizationId: org, name: 'Cliente Pix' } })
  const quote = await prisma.quote.create({ data: { organizationId: org, clientId: client.id, quoteNumber: 9001, status: 'ACCEPTED' } })
  quoteId = quote.id
  const sale = await prisma.sale.create({ data: { quoteId, total: 300000, downPayment: 100000, paymentType: 'INSTALLMENTS', installments: { create: [
    { dueDate: new Date('2030-01-10'), amount: 100000, paidAmount: 40000 },
    { dueDate: new Date('2030-02-10'), amount: 100000, paidAmount: 100000, status: 'PAID' },
  ] } }, include: { installments: { orderBy: { dueDate: 'asc' } } } })
  saleId = sale.id; inst1 = sale.installments[0].id; inst2 = sale.installments[1].id
})
afterAll(async () => {
  await prisma.installment.deleteMany({ where: { saleId } })
  await prisma.sale.deleteMany({ where: { id: saleId } })
  await prisma.quote.deleteMany({ where: { organizationId: org } })
  await prisma.client.deleteMany({ where: { organizationId: org } })
  await prisma.user.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.organization.deleteMany({ where: { id: { in: [org, other] } } })
  await prisma.$disconnect()
})
const get = (path: string, token = finance) => request(app).get(path).set('Authorization', `Bearer ${token}`)

it('charges the remaining balance of a partially paid installment', async () => {
  const res = await get(`/finance/receivables/installment/${inst1}/pix`)
  expect(res.status).toBe(200)
  expect(res.body).toMatchObject({ kind: 'INSTALLMENT', remainingAmount: 60000, label: 'Parcela 1 de 2', clientName: 'Cliente Pix', merchantName: 'Empresa Teste' })
  expect(res.body.payload).toContain('5406600.00')
  expect(res.body.payload).toContain('financeiro@empresa.com')
  expect(res.body.payload.slice(-4)).toBe(crc16(res.body.payload.slice(0, -4)))
})

it('returns Pix for the down payment and 409 for paid installments', async () => {
  const down = await get(`/finance/receivables/sale/${saleId}/pix`)
  expect(down.status).toBe(200)
  expect(down.body).toMatchObject({ kind: 'SALE', label: 'Entrada', remainingAmount: 100000 })
  expect((await get(`/finance/receivables/installment/${inst2}/pix`)).body.code).toBe('NOTHING_TO_PAY')
})

it('enforces roles and organization isolation', async () => {
  expect((await get(`/finance/receivables/installment/${inst1}/pix`, sales)).status).toBe(403)
  expect((await get(`/finance/receivables/installment/${inst1}/pix`, foreign)).status).toBe(404)
  expect((await get(`/finance/receivables/other/${inst1}/pix`)).status).toBe(400)
})

it('lists open Pix items for the quote PDF', async () => {
  const res = await get(`/quotes/${quoteId}/pix`, sales)
  expect(res.status).toBe(200)
  expect(res.body.configured).toBe(true)
  expect(res.body.items.map((item: { label: string; remainingAmount: number }) => [item.label, item.remainingAmount])).toEqual([['Entrada', 100000], ['Parcela 1 de 2', 60000]])
  expect((await get(`/quotes/${quoteId}/pix`, foreign)).status).toBe(404)
})

it('reports missing configuration', async () => {
  await prisma.organization.update({ where: { id: org }, data: { pixKeyType: null, pixKey: null, pixMerchantName: null, pixMerchantCity: null } })
  expect((await get(`/finance/receivables/installment/${inst1}/pix`)).body.code).toBe('PIX_NOT_CONFIGURED')
  expect((await get(`/quotes/${quoteId}/pix`, admin)).body).toEqual({ configured: false, items: [] })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/features/finance/finance.pix.integration.test.ts`
Expected: FAIL — 404 on new routes.

- [ ] **Step 3: Extract `buildSaleReceivables` (refactor, no behavior change)**

In `finance.service.ts`, move the body of the `for (const sale of sales)` loop in `getReceivables` into:

```ts
const saleReceivablesInclude = {
  quote: { select: { id: true, clientId: true, client: { select: { name: true } } } },
  installments: { orderBy: { dueDate: 'asc' } },
  payments: { select: { amount: true, installmentId: true } },
} satisfies Prisma.SaleInclude;
export type SaleForReceivables = Prisma.SaleGetPayload<{ include: typeof saleReceivablesInclude }>;

export function buildSaleReceivables(sale: SaleForReceivables, now: Date): Array<{ data: ReceivableResponse; referenceDate: Date }> {
  const rows: Array<{ data: ReceivableResponse; referenceDate: Date }> = [];
  // ...exact existing loop body, pushing into `rows`...
  return rows;
}

export function loadSaleForReceivables(where: Prisma.SaleWhereInput) {
  return prisma.sale.findFirst({ where, include: saleReceivablesInclude });
}
```

`getReceivables` then uses `include: saleReceivablesInclude` and `for (const sale of sales) rows.push(...buildSaleReceivables(sale, now))`. Import `Prisma` from `@prisma/client` if not yet imported.

Run: `cd server && npx jest src/features/finance/finance.routes.test.ts src/features/finance/finance.phase3.routes.test.ts`
Expected: PASS (unchanged behavior).

- [ ] **Step 4: Implement Pix service functions**

Append to `finance.service.ts`:

```ts
import { buildPixPayload, pixConfigFrom, type PixConfig } from '../../lib/pix';

export type PixReceivable = { kind: 'SALE' | 'INSTALLMENT'; id: string; label: string; dueDate: string | null; remainingAmount: number; payload: string };

export function buildPixItems(rows: ReceivableResponse[], installmentCount: number, config: PixConfig | null): PixReceivable[] {
  if (!config) return [];
  let installmentIndex = 0;
  const items: PixReceivable[] = [];
  for (const row of rows) {
    if (row.kind === 'INSTALLMENT') installmentIndex += 1;
    if (row.remainingAmount <= 0) continue;
    const label = row.kind === 'SALE' ? (installmentCount > 0 ? 'Entrada' : 'Pagamento à vista') : `Parcela ${installmentIndex} de ${installmentCount}`;
    items.push({
      kind: row.kind, id: row.id, label, dueDate: row.dueDate, remainingAmount: row.remainingAmount,
      payload: buildPixPayload({ key: config.pixKey, merchantName: config.pixMerchantName, merchantCity: config.pixMerchantCity, amountCents: row.remainingAmount, txid: row.id }),
    });
  }
  return items;
}

const orgPixSelect = { pixKeyType: true, pixKey: true, pixMerchantName: true, pixMerchantCity: true } as const;

export async function getReceivablePix(organizationId: string, kind: 'sale' | 'installment', id: string) {
  const sale = await loadSaleForReceivables(kind === 'sale'
    ? { id, quote: { organizationId } }
    : { quote: { organizationId }, installments: { some: { id } } });
  if (!sale) return { error: 'NOT_FOUND' as const };
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: orgPixSelect });
  const config = pixConfigFrom(org);
  if (!config) return { error: 'PIX_NOT_CONFIGURED' as const };
  const rows = buildSaleReceivables(sale, new Date()).map((row) => row.data);
  const target = rows.find((row) => row.id === id && row.kind === (kind === 'sale' ? 'SALE' : 'INSTALLMENT'));
  if (!target) return { error: 'NOT_FOUND' as const };
  const item = buildPixItems(rows, sale.installments.length, config).find((entry) => entry.id === id && entry.kind === target.kind);
  if (!item) return { error: 'NOTHING_TO_PAY' as const };
  return { pix: { ...item, amount: target.amount, merchantName: config.pixMerchantName, merchantCity: config.pixMerchantCity, clientName: target.clientName } };
}

export async function getQuotePix(organizationId: string, quoteId: string) {
  const sale = await loadSaleForReceivables({ quoteId, quote: { organizationId } });
  if (!sale) return { error: 'NOT_FOUND' as const };
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: orgPixSelect });
  const config = pixConfigFrom(org);
  const rows = buildSaleReceivables(sale, new Date()).map((row) => row.data);
  return { configured: config !== null, items: buildPixItems(rows, sale.installments.length, config) };
}
```

- [ ] **Step 5: Wire controllers and routes**

`finance.controller.ts`:

```ts
const pixParamsSchema = z.object({ kind: z.enum(['sale', 'installment']), id: z.string().min(1) });

export async function handleGetReceivablePix(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = pixParamsSchema.safeParse(req.params);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid params', code: 'VALIDATION_ERROR' }); return; }
    const result = await getReceivablePix((req as AuthenticatedRequest).user.organizationId!, parsed.data.kind, parsed.data.id);
    if ('error' in result) { res.status(result.error === 'NOT_FOUND' ? 404 : 409).json({ error: result.error, code: result.error }); return; }
    res.json(result.pix);
  } catch (err) { next(err); }
}
```

`finance.routes.ts`: `financeRouter.get('/receivables/:kind/:id/pix', handleGetReceivablePix);` (import it).

`quotes.controller.ts`:

```ts
export async function handleGetQuotePix(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await getQuotePix((req as AuthenticatedRequest).user.organizationId!, req.params.id as string)
    if ('error' in result) { res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }); return }
    res.json(result)
  } catch (err) { next(err) }
}
```

`quotes.routes.ts`: `quotesRouter.get('/:id/pix', authorize('ADMIN', 'SALES'), handleGetQuotePix)` placed **before** `quotesRouter.get('/:id', ...)`.

- [ ] **Step 6: Run tests**

Run: `cd server && npx jest src/features/finance src/features/quotes`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add server/src/features/finance server/src/features/quotes
git commit -m "feat(pix): expose Pix payloads for open receivables"
```

---

### Task 4: Pix no client (configurações, financeiro, PDF)

**Files:**
- Modify: `client/package.json` (deps `qrcode`, devDeps `@types/qrcode`)
- Create: `client/src/lib/pix.ts`, `client/src/lib/pix.test.ts`
- Create: `client/src/components/PixDialog.tsx`
- Modify: `client/src/features/organizations/types.ts`, `OrganizationSettingsPage.tsx`
- Modify: `client/src/features/finance/api.ts`, `FinanceDashboardPage.tsx`
- Modify: `client/src/features/quotes/api.ts`, `QuotePDF.ts`, `QuoteDetailPage.tsx:40-44`

**Interfaces:**
- Consumes: `GET /finance/receivables/:kind/:id/pix`, `GET /quotes/:id/pix`, org fields (Tasks 2–3).
- Produces:
  - `pixQrDataUrl(payload: string): Promise<string>`
  - `pixWhatsAppUrl(input: { companyName: string; label: string; amount: number; dueDate: string | null; payload: string }): string`
  - `<PixDialog pix={{ payload, label, amount, dueDate, companyName } | null} onClose={() => void} />` — reused by the public portal (Task 7).
  - `type PixKeyType`, `PixSettings` in organizations `types.ts`.

- [ ] **Step 1: Install dependency**

Run: `cd client && npm install qrcode && npm install -D @types/qrcode`
Expected: `package.json`/lock updated, no audit warnings (`npm audit` 0).

- [ ] **Step 2: Write the failing test**

```ts
// client/src/lib/pix.test.ts
import { describe, expect, it } from 'vitest'
import { pixQrDataUrl, pixWhatsAppUrl } from './pix'

describe('pixWhatsAppUrl', () => {
  it('builds a wa.me link with amount, due date and code', () => {
    const url = pixWhatsAppUrl({ companyName: 'Reformas X', label: 'Parcela 1 de 3', amount: 150007, dueDate: '2030-01-10', payload: '000201ABC' })
    expect(url.startsWith('https://wa.me/?text=')).toBe(true)
    const text = decodeURIComponent(url.slice('https://wa.me/?text='.length))
    expect(text).toContain('Reformas X')
    expect(text).toContain('Parcela 1 de 3')
    expect(text).toMatch(/R\$\s1\.500,07/)
    expect(text).toContain('10/01/2030')
    expect(text).toContain('000201ABC')
  })

  it('omits due date when absent', () => {
    const text = decodeURIComponent(pixWhatsAppUrl({ companyName: 'X', label: 'Entrada', amount: 100, dueDate: null, payload: 'P' }).split('text=')[1])
    expect(text).not.toContain('vencimento')
  })
})

describe('pixQrDataUrl', () => {
  it('returns a PNG data URL', async () => {
    expect(await pixQrDataUrl('000201')).toMatch(/^data:image\/png;base64,/)
  })
})
```

Run: `cd client && npx vitest run src/lib/pix.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `client/src/lib/pix.ts`**

```ts
import QRCode from 'qrcode'
import { formatCurrency } from '@/lib/format'

export function pixQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, { errorCorrectionLevel: 'M', margin: 2, width: 320 })
}

const brDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

export function pixWhatsAppUrl(input: { companyName: string; label: string; amount: number; dueDate: string | null; payload: string }): string {
  const lines = [
    `Olá! Segue o Pix de ${input.companyName}.`,
    `${input.label}: ${formatCurrency(input.amount)}${input.dueDate ? ` (vencimento ${brDate(input.dueDate)})` : ''}`,
    '',
    'Pix copia e cola:',
    input.payload,
  ]
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`
}
```

Check `client/src/lib/format.ts` exports `formatCurrency(cents)`; it is already used as `formatCurrency(order.amount)` with cents in `PublicChangeOrderPage.tsx`.

Run: `cd client && npx vitest run src/lib/pix.test.ts`
Expected: PASS. (`qrcode` works in Node; if the vitest environment is `jsdom` and canvas is missing, `toDataURL` still works because `qrcode` renders PNG in pure JS on Node.)

- [ ] **Step 4: `PixDialog` component**

```tsx
// client/src/components/PixDialog.tsx
import { useEffect, useState } from 'react'
import { formatCurrency } from '@/lib/format'
import { pixQrDataUrl, pixWhatsAppUrl } from '@/lib/pix'

export type PixDialogData = { payload: string; label: string; amount: number; dueDate: string | null; companyName: string }

export function PixDialog({ pix, onClose, showWhatsApp = true }: { pix: PixDialogData | null; onClose: () => void; showWhatsApp?: boolean }) {
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => { setCopied(false); setQr(''); if (pix) void pixQrDataUrl(pix.payload).then(setQr) }, [pix])
  if (!pix) return null
  async function copy() {
    await navigator.clipboard.writeText(pix!.payload)
    setCopied(true)
  }
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal pix-dialog" role="dialog" aria-modal="true" aria-labelledby="pix-dialog-title" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === 'Escape') onClose() }}>
        <h2 id="pix-dialog-title">Pix · {pix.label}</h2>
        <p className="pix-dialog__amount">{formatCurrency(pix.amount)}{pix.dueDate ? ` · vence ${pix.dueDate.slice(0, 10).split('-').reverse().join('/')}` : ''}</p>
        {qr ? <img className="pix-dialog__qr" src={qr} alt="QR Code Pix" width={240} height={240} /> : <p>Gerando QR Code…</p>}
        <label className="pix-dialog__code">Pix copia e cola<textarea readOnly rows={3} value={pix.payload} onFocus={(event) => event.currentTarget.select()} /></label>
        <div className="pix-dialog__actions">
          <button type="button" className="works-action-button works-action-button--primary" onClick={() => void copy()}>{copied ? 'Código copiado' : 'Copiar código'}</button>
          {showWhatsApp && <a className="works-action-button" href={pixWhatsAppUrl(pix)} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>}
          <button type="button" className="works-action-button" onClick={onClose}>Fechar</button>
        </div>
        <p role="status" className="sr-only">{copied ? 'Código Pix copiado' : ''}</p>
      </div>
    </div>
  )
}
```

Before writing, check `ConfirmModal.tsx` for the existing modal class names (`modal-backdrop`/`modal` or other) and use the same ones; add `.pix-dialog*` rules to `client/src/index.css` next to the modal styles: QR centered, textarea full width with monospace 13px, actions wrap.

- [ ] **Step 5: Organization settings section**

`organizations/types.ts`:

```ts
export type PixKeyType = 'CPF' | 'CNPJ' | 'EMAIL' | 'PHONE' | 'EVP'
export interface PixSettings { pixKeyType: PixKeyType; pixKey: string; pixMerchantName: string; pixMerchantCity: string }
```

Add to `CurrentOrganization`: `pixKeyType: PixKeyType | null; pixKey: string | null; pixMerchantName: string | null; pixMerchantCity: string | null`. Add to `UpdateOrgSettingsPayload`: `pix?: PixSettings | null`.

`OrganizationSettingsPage.tsx`: new section `<section aria-labelledby="pix-settings-title">` with heading "Recebimento por Pix", using the page's existing form/field patterns (read the file first and mirror its input/label/button classes). Fields:
- `Tipo de chave` select: CPF, CNPJ, E-mail, Telefone, Chave aleatória.
- `Chave Pix` input.
- `Nome do recebedor` input (default to org name when empty), `maxLength={60}`, helper "Até 25 letras aparecem no app do banco".
- `Cidade` input, `maxLength={60}`, helper "Até 15 letras".
- Preview line: `O cliente vai ver: {preview(name, 25)} · {preview(city, 15)}`, where `preview` strips accents with `normalize('NFD').replace(/[̀-ͯ]/g, '')`, removes non `[A-Za-z0-9 ]`, uppercases nothing, slices.
- Fixed warning paragraph: "Confira a chave. Pagamento feito em chave errada não volta."
- Buttons "Salvar Pix" (sends `{ pix: {...} }`) and "Remover Pix" (sends `{ pix: null }`, only shown if configured).
- Error `INVALID_PIX_KEY` → "Chave Pix inválida para o tipo escolhido."

Only render editable inputs when `role === 'ADMIN'` (follow how the page already gates edits).

- [ ] **Step 6: Financeiro — botão Pix**

`finance/api.ts`:

```ts
export type ReceivablePix = { kind: 'SALE' | 'INSTALLMENT'; id: string; label: string; dueDate: string | null; remainingAmount: number; amount: number; payload: string; merchantName: string; merchantCity: string; clientName: string }
export async function getReceivablePix(kind: 'sale' | 'installment', id: string): Promise<ReceivablePix> {
  const { data } = await api.get<ReceivablePix>(`/finance/receivables/${kind}/${id}/pix`)
  return data
}
```

`FinanceDashboardPage.tsx`: load current org with the existing org hook (`useCurrentOrganization` or equivalent in `organizations/hooks.ts`) to know `pixKey !== null`. In each receivable row with `remainingAmount > 0`, add a button `Pix` next to the receive button:
- disabled + `title="Cadastre a chave Pix em Configurações"` when not configured;
- on click: `getReceivablePix(row.kind === 'SALE' ? 'sale' : 'installment', row.id)` then set state `pixDialog = { payload, label: \`${pix.label} · ${pix.clientName}\`, amount: pix.remainingAmount, dueDate: pix.dueDate, companyName: pix.merchantName }`; on error show the page's existing toast with "Não foi possível gerar o Pix".
- render `<PixDialog pix={pixDialog} onClose={() => setPixDialog(null)} />` next to `ReceivePaymentModal`.

- [ ] **Step 7: PDF com Pix**

`quotes/api.ts`:

```ts
export type QuotePix = { configured: boolean; items: Array<{ kind: 'SALE' | 'INSTALLMENT'; id: string; label: string; dueDate: string | null; remainingAmount: number; payload: string }> }
export async function getQuotePix(id: string): Promise<QuotePix> {
  const { data } = await api.get<QuotePix>(`/quotes/${id}/pix`)
  return data
}
```

`QuoteDetailPage.tsx` (around line 40): when `quote.sale` exists, fetch `getQuotePix(quote.id)` inside a `try/catch` (failure → `undefined`), and pass it: `generateQuotePDF(toQuotePdfInput(quote, currentOrg), pix)`.

`QuotePDF.ts`: change signature to `generateQuotePDF(input, pix?: QuotePix)`. After the "Formas de pagamento" block, if `pix?.items.length`:
- add page if `y + 70 > pageH - 30`;
- header bar "PAGAMENTO VIA PIX" (same style as the clause header: navy fill, white bold 9pt);
- QR of `pix.items[0]` (generated with `await pixQrDataUrl(...)`) at 32×32 mm on the left, with label, value and due date beside it;
- below, for each item: `label · valor · vencimento`, then the payload in 6.5pt courier, wrapped with `doc.splitTextToSize(payload, contentW)`;
- footer line 7pt muted: "Pague pelo app do seu banco. O código já inclui o valor."

Keep `QuotePDF.test.ts` passing; add one test there that calls the internal layout helper only if one already exists — otherwise rely on E2E and manual check (jsPDF output is binary).

- [ ] **Step 8: Run checks**

Run: `cd client && npm run test && npm run lint && npm run build`
Expected: all PASS.

- [ ] **Step 9: Commit**

```bash
git add client
git commit -m "feat(pix): Pix settings, receivable Pix dialog and PDF codes"
```

---

### Task 5: Portal do cliente — servidor

**Files:**
- Modify: `server/src/prisma/schema.prisma` (`WorkPortalLink`, relations, `clientVisible`)
- Create: `server/src/prisma/migrations/20261002110000_work_client_portal/migration.sql`
- Create: `server/src/features/works/work-portal.service.ts`
- Create: `server/src/features/works/work-portal.routes.ts`
- Modify: `server/src/features/works/works.routes.ts` (mount), `works.service.ts:147-186` (`clientVisible` in responses)
- Modify: `server/src/features/public/public.routes.ts`, `public.controller.ts`
- Test: `server/src/features/works/work-portal.integration.test.ts`

**Interfaces:**
- Consumes: `buildSaleReceivables`, `loadSaleForReceivables`, `buildPixItems` (Task 3); `pixConfigFrom` (Task 1); `createWorkFileToken` (`work-file-links.ts`); `recordAuditEvent` (`lib/audit.ts`).
- Produces:
  - Internal routes (all under `/works`): `GET /:id/portal`, `POST /:id/portal` → `201 { token }`, `PATCH /:id/portal { showFinancial: boolean }`, `DELETE /:id/portal` → 204, `PATCH /:id/diary/:entryId { clientVisible: boolean }`, `PATCH /:id/files/:fileId { clientVisible: boolean }`.
  - `GET /:id/portal` → `{ active: false } | { active: true; showFinancial: boolean; createdAt: string; lastViewedAt: string | null }`.
  - Public: `GET /public/work-portal/:token` → `PublicWorkPortal` (shape below).
  - Work file and diary responses gain `clientVisible: boolean`.

```ts
export type PublicWorkPortal = {
  organization: { name: string; logoUrl: string | null; phone: string | null; email: string | null }
  work: { name: string; address: string | null; status: 'PLANNING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED'; plannedStartAt: string | null; plannedEndAt: string | null }
  progress: { completedStages: number; totalStages: number; percent: number }
  stages: Array<{ name: string; status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'; dueDate: string | null; completedAt: string | null }>
  diary: Array<{ id: string; happenedAt: string; body: string; photos: Array<{ url: string; name: string }> }>
  documents: Array<{ url: string; name: string; category: string; createdAt: string }>
  changeOrders: Array<{ title: string; amount: number; additionalDays: number; status: 'SHARED' | 'ACCEPTED' | 'REJECTED'; decidedAt: string | null }>
  payments: null | Array<{ kind: 'SALE' | 'INSTALLMENT'; label: string; dueDate: string | null; amount: number; remainingAmount: number; status: 'PENDING' | 'PAID' | 'OVERDUE'; pix: { payload: string } | null }>
}
```

Stages with status `CANCELLED` are excluded from `stages` and from `totalStages`. `percent = totalStages === 0 ? 0 : Math.round(completedStages / totalStages * 100)`. File `url` = `/public/work-files/${createWorkFileToken(id)}` (relative path; client prefixes `config.apiBaseUrl`).

- [ ] **Step 1: Schema + migration**

`schema.prisma`:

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

Add `portalLinks WorkPortalLink[]` to `Work`; `clientVisible Boolean @default(false)` to `WorkDiaryEntry` and `WorkFile`.

`migration.sql`:

```sql
ALTER TABLE "WorkDiaryEntry" ADD COLUMN "clientVisible" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "WorkFile" ADD COLUMN "clientVisible" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "WorkPortalLink" (
  "id" TEXT NOT NULL,
  "workId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "showFinancial" BOOLEAN NOT NULL DEFAULT true,
  "createdByUserId" TEXT,
  "lastViewedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkPortalLink_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkPortalLink_tokenHash_key" ON "WorkPortalLink"("tokenHash");
CREATE INDEX "WorkPortalLink_workId_revokedAt_idx" ON "WorkPortalLink"("workId", "revokedAt");
ALTER TABLE "WorkPortalLink" ADD CONSTRAINT "WorkPortalLink_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```

Run: `cd server && npx prisma migrate deploy && npx prisma generate && npx jest src/prisma/migration-safety.test.ts`
Expected: applied; migration-safety PASS.

- [ ] **Step 2: Write the failing test**

```ts
// server/src/features/works/work-portal.integration.test.ts
import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'

jest.setTimeout(30000)
let org: string, other: string, admin: string, sales: string, finance: string, foreign: string
let workId: string, visibleEntry: string, hiddenEntry: string, visibleDoc: string, hiddenPhotoFile: string
const SECRET = { cost: 'Cimento secreto', supplier: 'Fornecedor Oculto', note: 'Nota interna confidencial', hidden: 'Registro interno nao publicado', budget: 'Linha de orcamento privada' }

beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: 'Portal Org', phone: '1199999', pixKeyType: 'EMAIL', pixKey: 'pix@portal.com', pixMerchantName: 'Portal Org', pixMerchantCity: 'Santos' } })).id
  other = (await prisma.organization.create({ data: { name: 'Portal Other' } })).id
  async function token(organizationId: string, role: 'ADMIN' | 'SALES' | 'FINANCE') {
    const user = await prisma.user.create({ data: { email: `${organizationId}-${role}@portal.test`, passwordHash: 'unused', organizationId, role } })
    return signAccessToken({ userId: user.id, role, organizationId, subscriptionStatus: null })
  }
  admin = await token(org, 'ADMIN'); sales = await token(org, 'SALES'); finance = await token(org, 'FINANCE'); foreign = await token(other, 'ADMIN')
  const client = await prisma.client.create({ data: { organizationId: org, name: 'Cliente Portal', taxId: '52998224725' } })
  const quote = await prisma.quote.create({ data: { organizationId: org, clientId: client.id, quoteNumber: 9100, status: 'ACCEPTED' } })
  const sale = await prisma.sale.create({ data: { quoteId: quote.id, total: 200000, downPayment: 0, paymentType: 'INSTALLMENTS', installments: { create: [{ dueDate: new Date('2030-03-10'), amount: 200000, paidAmount: 50000 }] } } })
  const work = await prisma.work.create({ data: { organizationId: org, name: 'Casa Portal', address: 'Rua A, 1', clientId: client.id, saleId: sale.id, status: 'IN_PROGRESS', stages: { create: [
    { name: 'Demolição', order: 0, status: 'COMPLETED', completedAt: new Date('2030-01-05') },
    { name: 'Elétrica', order: 1, status: 'IN_PROGRESS' },
    { name: 'Cancelada', order: 2, status: 'CANCELLED' },
  ] } } })
  workId = work.id
  visibleEntry = (await prisma.workDiaryEntry.create({ data: { organizationId: org, workId, body: 'Paredes demolidas', happenedAt: new Date('2030-01-05'), clientVisible: true } })).id
  hiddenEntry = (await prisma.workDiaryEntry.create({ data: { organizationId: org, workId, body: SECRET.hidden, happenedAt: new Date('2030-01-06') } })).id
  const fileBase = { organizationId: org, workId, storagePublicId: 'x', storageResourceType: 'image', mimeType: 'image/png', sizeBytes: 10 }
  await prisma.workFile.create({ data: { ...fileBase, originalName: 'foto-visivel.png', category: 'PHOTO', diaryEntryId: visibleEntry } })
  hiddenPhotoFile = (await prisma.workFile.create({ data: { ...fileBase, originalName: 'foto-oculta.png', category: 'PHOTO', diaryEntryId: hiddenEntry, clientVisible: true } })).id
  visibleDoc = (await prisma.workFile.create({ data: { ...fileBase, originalName: 'projeto.pdf', mimeType: 'application/pdf', category: 'PROJECT', clientVisible: true } })).id
  await prisma.workFile.create({ data: { ...fileBase, originalName: 'contrato-interno.pdf', mimeType: 'application/pdf', category: 'CONTRACT' } })
  await prisma.workNote.create({ data: { workId, body: SECRET.note } })
  await prisma.workBudgetLine.create({ data: { workId, description: SECRET.budget, amount: 1000 } })
  await prisma.workCost.create({ data: { workId, description: SECRET.cost, supplierName: SECRET.supplier, category: 'Material', amount: 7777, requestKey: 'portal-cost' } })
  await prisma.workChangeOrder.create({ data: { workId, title: 'Rascunho interno', scope: 'x', amount: 1, dueDate: new Date('2030-01-01'), validUntil: new Date('2030-01-01') } })
  await prisma.workChangeOrder.create({ data: { workId, title: 'Pintura extra', scope: 'x', amount: 30000, additionalDays: 3, status: 'ACCEPTED', decidedAt: new Date('2030-01-07'), dueDate: new Date('2030-01-01'), validUntil: new Date('2030-01-01') } })
})
afterAll(async () => {
  await prisma.work.deleteMany({ where: { organizationId: org } })
  await prisma.installment.deleteMany({ where: { sale: { quote: { organizationId: org } } } })
  await prisma.sale.deleteMany({ where: { quote: { organizationId: org } } })
  await prisma.quote.deleteMany({ where: { organizationId: org } })
  await prisma.client.deleteMany({ where: { organizationId: org } })
  await prisma.auditEvent.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.user.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.organization.deleteMany({ where: { id: { in: [org, other] } } })
  await prisma.$disconnect()
})
const as = (token: string) => ({ Authorization: `Bearer ${token}` })
const generate = async (token = sales) => request(app).post(`/works/${workId}/portal`).set(as(token))
const readPublic = (token: string) => request(app).get(`/public/work-portal/${token}`)

it('generates a link that exposes only published data', async () => {
  const created = await generate()
  expect(created.status).toBe(201)
  const res = await readPublic(created.body.token)
  expect(res.status).toBe(200)
  expect(res.headers['cache-control']).toContain('no-store')
  expect(res.body.organization).toEqual({ name: 'Portal Org', logoUrl: null, phone: '1199999', email: null })
  expect(res.body.progress).toEqual({ completedStages: 1, totalStages: 2, percent: 50 })
  expect(res.body.stages.map((s: { name: string }) => s.name)).toEqual(['Demolição', 'Elétrica'])
  expect(res.body.diary).toHaveLength(1)
  expect(res.body.diary[0]).toMatchObject({ id: visibleEntry, body: 'Paredes demolidas', photos: [{ name: 'foto-visivel.png' }] })
  expect(res.body.diary[0].photos[0].url).toMatch(/^\/public\/work-files\//)
  expect(res.body.documents.map((d: { name: string }) => d.name)).toEqual(['projeto.pdf'])
  expect(res.body.changeOrders).toEqual([{ title: 'Pintura extra', amount: 30000, additionalDays: 3, status: 'ACCEPTED', decidedAt: expect.any(String) }])
  expect(res.body.payments).toHaveLength(1)
  expect(res.body.payments[0]).toMatchObject({ kind: 'INSTALLMENT', label: 'Parcela 1 de 1', amount: 200000, remainingAmount: 150000 })
  expect(res.body.payments[0].pix.payload).toContain('pix@portal.com')
  const serialized = JSON.stringify(res.body)
  for (const secret of Object.values(SECRET)) expect(serialized).not.toContain(secret)
  for (const forbidden of ['foto-oculta.png', 'contrato-interno.pdf', 'Rascunho interno', '52998224725', '@portal.test', '7777', hiddenPhotoFile]) expect(serialized).not.toContain(forbidden)
  const status = await request(app).get(`/works/${workId}/portal`).set(as(finance))
  expect(status.body).toMatchObject({ active: true, showFinancial: true, lastViewedAt: expect.any(String) })
})

it('regenerating revokes the previous link and leaves one active link under concurrency', async () => {
  const first = await generate()
  const [a, b] = await Promise.all([generate(), generate()])
  expect((await readPublic(first.body.token)).status).toBe(404)
  const okCount = [(await readPublic(a.body.token)).status, (await readPublic(b.body.token)).status].filter((s) => s === 200).length
  expect(okCount).toBe(1)
  expect(await prisma.workPortalLink.count({ where: { workId, revokedAt: null } })).toBe(1)
})

it('hides payments when showFinancial is off and returns 404 after revoke', async () => {
  const created = await generate()
  expect((await request(app).patch(`/works/${workId}/portal`).set(as(sales)).send({ showFinancial: false })).status).toBe(200)
  expect((await readPublic(created.body.token)).body.payments).toBeNull()
  expect((await request(app).delete(`/works/${workId}/portal`).set(as(sales))).status).toBe(204)
  expect((await request(app).delete(`/works/${workId}/portal`).set(as(sales))).status).toBe(204)
  const gone = await readPublic(created.body.token)
  expect(gone.status).toBe(404)
  expect(gone.body).toEqual({ error: 'Portal not found', code: 'PORTAL_NOT_FOUND' })
})

it('returns 404 for cancelled works and unknown tokens', async () => {
  const created = await generate()
  await prisma.work.update({ where: { id: workId }, data: { status: 'CANCELLED' } })
  expect((await readPublic(created.body.token)).status).toBe(404)
  await prisma.work.update({ where: { id: workId }, data: { status: 'IN_PROGRESS' } })
  expect((await readPublic('nao-existe')).status).toBe(404)
})

it('enforces roles and organization isolation', async () => {
  expect((await generate(finance)).status).toBe(403)
  expect((await request(app).post(`/works/${workId}/portal`).set(as(foreign))).status).toBe(404)
  expect((await request(app).get(`/works/${workId}/portal`).set(as(foreign))).status).toBe(404)
  expect((await request(app).patch(`/works/${workId}/diary/${hiddenEntry}`).set(as(foreign)).send({ clientVisible: true })).status).toBe(404)
})

it('toggles visibility of diary entries and files', async () => {
  const entry = await request(app).patch(`/works/${workId}/diary/${hiddenEntry}`).set(as(admin)).send({ clientVisible: true })
  expect(entry.status).toBe(200)
  expect(entry.body.clientVisible).toBe(true)
  const file = await request(app).patch(`/works/${workId}/files/${visibleDoc}`).set(as(admin)).send({ clientVisible: false })
  expect(file.body.clientVisible).toBe(false)
  expect((await request(app).patch(`/works/${workId}/files/${visibleDoc}`).set(as(admin)).send({ clientVisible: 'yes' })).status).toBe(400)
  expect(await prisma.auditEvent.count({ where: { organizationId: org, action: { startsWith: 'WORK_PORTAL' } } })).toBeGreaterThan(0)
})
```

Before running, check `WorkCost` required fields in `schema.prisma` and adjust the `prisma.workCost.create` data to satisfy them (keep `description`, `supplierName`, `amount`).

- [ ] **Step 3: Run test to verify it fails**

Run: `cd server && npx jest src/features/works/work-portal.integration.test.ts`
Expected: FAIL — 404 on `/works/:id/portal`.

- [ ] **Step 4: Implement `work-portal.service.ts`**

```ts
import { createHash, randomBytes } from 'crypto'
import { prisma } from '../../lib/prisma'
import { recordAuditEvent } from '../../lib/audit'
import { pixConfigFrom } from '../../lib/pix'
import { createWorkFileToken } from './work-file-links'
import { buildPixItems, buildSaleReceivables, loadSaleForReceivables } from '../finance/finance.service'

const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const iso = (date: Date | null) => date?.toISOString() ?? null
const fileUrl = (id: string) => `/public/work-files/${createWorkFileToken(id)}`

async function findWork(workId: string, organizationId: string) {
  return prisma.work.findFirst({ where: { id: workId, organizationId }, select: { id: true } })
}

export async function getPortalStatus(workId: string, organizationId: string) {
  if (!(await findWork(workId, organizationId))) return { error: 'NOT_FOUND' as const }
  const link = await prisma.workPortalLink.findFirst({ where: { workId, revokedAt: null }, orderBy: { createdAt: 'desc' } })
  if (!link) return { status: { active: false as const } }
  return { status: { active: true as const, showFinancial: link.showFinancial, createdAt: link.createdAt.toISOString(), lastViewedAt: iso(link.lastViewedAt) } }
}

export async function createPortalLink(workId: string, organizationId: string, actorUserId: string) {
  return prisma.$transaction(async (tx) => {
    // Serializa geração concorrente na mesma obra.
    const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Work" WHERE "id" = ${workId} AND "organizationId" = ${organizationId} FOR UPDATE`
    if (locked.length === 0) return { error: 'NOT_FOUND' as const }
    const previous = await tx.workPortalLink.findFirst({ where: { workId, revokedAt: null }, orderBy: { createdAt: 'desc' }, select: { showFinancial: true } })
    await tx.workPortalLink.updateMany({ where: { workId, revokedAt: null }, data: { revokedAt: new Date() } })
    const token = randomBytes(32).toString('base64url')
    const link = await tx.workPortalLink.create({ data: { workId, tokenHash: hash(token), createdByUserId: actorUserId, showFinancial: previous?.showFinancial ?? true } })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: previous ? 'WORK_PORTAL_REGENERATED' : 'WORK_PORTAL_CREATED', entityType: 'Work', entityId: workId, metadata: { linkId: link.id } })
    return { token }
  }, { maxWait: 10000, timeout: 15000 })
}

export async function updatePortalLink(workId: string, organizationId: string, actorUserId: string, showFinancial: boolean) {
  if (!(await findWork(workId, organizationId))) return { error: 'NOT_FOUND' as const }
  return prisma.$transaction(async (tx) => {
    const link = await tx.workPortalLink.findFirst({ where: { workId, revokedAt: null } })
    if (!link) return { error: 'NOT_FOUND' as const }
    await tx.workPortalLink.update({ where: { id: link.id }, data: { showFinancial } })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_PORTAL_UPDATED', entityType: 'Work', entityId: workId, metadata: { showFinancial } })
    return { ok: true as const }
  })
}

export async function revokePortalLink(workId: string, organizationId: string, actorUserId: string) {
  if (!(await findWork(workId, organizationId))) return { error: 'NOT_FOUND' as const }
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.workPortalLink.updateMany({ where: { workId, revokedAt: null }, data: { revokedAt: new Date() } })
    if (count > 0) await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_PORTAL_REVOKED', entityType: 'Work', entityId: workId })
  })
  return { ok: true as const }
}

export async function setDiaryVisibility(workId: string, entryId: string, organizationId: string, actorUserId: string, clientVisible: boolean) {
  const entry = await prisma.workDiaryEntry.findFirst({ where: { id: entryId, workId, organizationId }, select: { id: true } })
  if (!entry) return { error: 'NOT_FOUND' as const }
  await prisma.$transaction(async (tx) => {
    await tx.workDiaryEntry.update({ where: { id: entryId }, data: { clientVisible } })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_PORTAL_DIARY_VISIBILITY', entityType: 'WorkDiaryEntry', entityId: entryId, metadata: { workId, clientVisible } })
  })
  return { result: { id: entryId, clientVisible } }
}

export async function setFileVisibility(workId: string, fileId: string, organizationId: string, actorUserId: string, clientVisible: boolean) {
  const file = await prisma.workFile.findFirst({ where: { id: fileId, workId, organizationId }, select: { id: true } })
  if (!file) return { error: 'NOT_FOUND' as const }
  await prisma.$transaction(async (tx) => {
    await tx.workFile.update({ where: { id: fileId }, data: { clientVisible } })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_PORTAL_FILE_VISIBILITY', entityType: 'WorkFile', entityId: fileId, metadata: { workId, clientVisible } })
  })
  return { result: { id: fileId, clientVisible } }
}

export async function getPublicWorkPortal(token: string) {
  const link = await prisma.workPortalLink.findUnique({
    where: { tokenHash: hash(token) },
    select: { id: true, revokedAt: true, showFinancial: true, work: { select: {
      id: true, organizationId: true, saleId: true, name: true, address: true, status: true, plannedStartAt: true, plannedEndAt: true,
      organization: { select: { name: true, logoUrl: true, phone: true, email: true, isActive: true, pixKeyType: true, pixKey: true, pixMerchantName: true, pixMerchantCity: true } },
      stages: { where: { status: { not: 'CANCELLED' } }, orderBy: { order: 'asc' }, select: { name: true, status: true, dueDate: true, completedAt: true } },
      diaryEntries: { where: { clientVisible: true }, orderBy: [{ happenedAt: 'desc' }, { createdAt: 'desc' }], take: 50, select: { id: true, happenedAt: true, body: true, files: { orderBy: { createdAt: 'asc' }, select: { id: true, originalName: true } } } },
      files: { where: { clientVisible: true, diaryEntryId: null }, orderBy: { createdAt: 'desc' }, select: { id: true, originalName: true, category: true, createdAt: true } },
      changeOrders: { where: { status: { in: ['SHARED', 'ACCEPTED', 'REJECTED'] } }, orderBy: { createdAt: 'asc' }, select: { title: true, amount: true, additionalDays: true, status: true, decidedAt: true } },
    } } },
  })
  if (!link || link.revokedAt || link.work.status === 'CANCELLED' || !link.work.organization.isActive) return { error: 'NOT_FOUND' as const }
  await prisma.workPortalLink.update({ where: { id: link.id }, data: { lastViewedAt: new Date() } })
  const { work } = link
  const completedStages = work.stages.filter((stage) => stage.status === 'COMPLETED').length
  let payments = null
  if (link.showFinancial && work.saleId) {
    const sale = await loadSaleForReceivables({ id: work.saleId, quote: { organizationId: work.organizationId } })
    if (sale) {
      const rows = buildSaleReceivables(sale, new Date()).map((row) => row.data)
      const pixItems = buildPixItems(rows, sale.installments.length, pixConfigFrom(work.organization))
      let installmentIndex = 0
      payments = rows.map((row) => {
        if (row.kind === 'INSTALLMENT') installmentIndex += 1
        const label = row.kind === 'SALE' ? (sale.installments.length > 0 ? 'Entrada' : 'Pagamento à vista') : `Parcela ${installmentIndex} de ${sale.installments.length}`
        const pix = pixItems.find((item) => item.id === row.id && item.kind === row.kind)
        return { kind: row.kind, label, dueDate: row.dueDate, amount: row.amount, remainingAmount: row.remainingAmount, status: row.status, pix: pix ? { payload: pix.payload } : null }
      })
    }
  }
  return { portal: {
    organization: { name: work.organization.name, logoUrl: work.organization.logoUrl, phone: work.organization.phone, email: work.organization.email },
    work: { name: work.name, address: work.address, status: work.status, plannedStartAt: iso(work.plannedStartAt), plannedEndAt: iso(work.plannedEndAt) },
    progress: { completedStages, totalStages: work.stages.length, percent: work.stages.length === 0 ? 0 : Math.round((completedStages / work.stages.length) * 100) },
    stages: work.stages.map((stage) => ({ name: stage.name, status: stage.status, dueDate: iso(stage.dueDate), completedAt: iso(stage.completedAt) })),
    diary: work.diaryEntries.map((entry) => ({ id: entry.id, happenedAt: entry.happenedAt.toISOString(), body: entry.body, photos: entry.files.map((file) => ({ url: fileUrl(file.id), name: file.originalName })) })),
    documents: work.files.map((file) => ({ url: fileUrl(file.id), name: file.originalName, category: file.category, createdAt: file.createdAt.toISOString() })),
    changeOrders: work.changeOrders.map((order) => ({ title: order.title, amount: order.amount, additionalDays: order.additionalDays, status: order.status, decidedAt: iso(order.decidedAt) })),
    payments,
  } }
}
```

DRY note: the label logic duplicates `buildPixItems`. Extract `receivableLabel(row, installmentIndex, installmentCount)` into `finance.service.ts`, export it, and use it in both `buildPixItems` and here.

- [ ] **Step 5: Routes**

```ts
// server/src/features/works/work-portal.routes.ts
import { Router, type Request, type Response, type NextFunction } from 'express'
import { z } from 'zod'
import { authorize } from '../../middlewares/authorize'
import type { AuthenticatedRequest } from '../../middlewares/authenticate'
import { createPortalLink, getPortalStatus, revokePortalLink, setDiaryVisibility, setFileVisibility, updatePortalLink } from './work-portal.service'

export const workPortalRouter = Router()
const user = (req: Request) => (req as AuthenticatedRequest).user
const notFound = (res: Response) => res.status(404).json({ error: 'NOT_FOUND', code: 'NOT_FOUND' })
const invalid = (res: Response) => res.status(400).json({ error: 'VALIDATION_ERROR', code: 'VALIDATION_ERROR' })
const visibility = z.object({ clientVisible: z.boolean() })
const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next) }

workPortalRouter.get('/:id/portal', authorize('ADMIN', 'SALES', 'FINANCE'), wrap(async (req, res) => {
  const result = await getPortalStatus(req.params.id as string, user(req).organizationId!)
  if ('error' in result) return notFound(res)
  res.json(result.status)
}))
workPortalRouter.post('/:id/portal', authorize('ADMIN', 'SALES'), wrap(async (req, res) => {
  const result = await createPortalLink(req.params.id as string, user(req).organizationId!, user(req).userId)
  if ('error' in result) return notFound(res)
  res.status(201).json(result)
}))
workPortalRouter.patch('/:id/portal', authorize('ADMIN', 'SALES'), wrap(async (req, res) => {
  const parsed = z.object({ showFinancial: z.boolean() }).safeParse(req.body)
  if (!parsed.success) return invalid(res)
  const result = await updatePortalLink(req.params.id as string, user(req).organizationId!, user(req).userId, parsed.data.showFinancial)
  if ('error' in result) return notFound(res)
  res.json({ showFinancial: parsed.data.showFinancial })
}))
workPortalRouter.delete('/:id/portal', authorize('ADMIN', 'SALES'), wrap(async (req, res) => {
  const result = await revokePortalLink(req.params.id as string, user(req).organizationId!, user(req).userId)
  if ('error' in result) return notFound(res)
  res.status(204).send()
}))
workPortalRouter.patch('/:id/diary/:entryId', authorize('ADMIN', 'SALES'), wrap(async (req, res) => {
  const parsed = visibility.safeParse(req.body)
  if (!parsed.success) return invalid(res)
  const result = await setDiaryVisibility(req.params.id as string, req.params.entryId as string, user(req).organizationId!, user(req).userId, parsed.data.clientVisible)
  if ('error' in result) return notFound(res)
  res.json(result.result)
}))
workPortalRouter.patch('/:id/files/:fileId', authorize('ADMIN', 'SALES'), wrap(async (req, res) => {
  const parsed = visibility.safeParse(req.body)
  if (!parsed.success) return invalid(res)
  const result = await setFileVisibility(req.params.id as string, req.params.fileId as string, user(req).organizationId!, user(req).userId, parsed.data.clientVisible)
  if ('error' in result) return notFound(res)
  res.json(result.result)
}))
```

Verify `AuthenticatedRequest` is exported from `middlewares/authenticate.ts` (it is used by other controllers; copy their import line).

`works.routes.ts`: after `worksRouter.use(commercialRouter)` add `worksRouter.use(workPortalRouter)`.

`public.controller.ts`:

```ts
import { getPublicWorkPortal } from '../works/work-portal.service'

export async function handleGetPublicWorkPortal(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await getPublicWorkPortal(req.params.token as string)
    if ('error' in result) { res.status(404).json({ error: 'Portal not found', code: 'PORTAL_NOT_FOUND' }); return }
    res.json(result.portal)
  } catch (err) { next(err) }
}
```

`public.routes.ts`: `publicRouter.get('/work-portal/:token', publicReadRateLimit, handleGetPublicWorkPortal)`.

`works.service.ts`: add `clientVisible: file.clientVisible` to `workFileResponse` and `clientVisible: entry.clientVisible` to `workDiaryResponse`; make sure the `WorkFileSource`/`WorkDiarySource` types/includes carry the field (they select full rows; if they use `select`, add `clientVisible: true`).

- [ ] **Step 6: Run tests**

Run: `cd server && npx jest src/features/works src/features/public`
Expected: PASS (new + existing). Then full suite: `cd server && npm test` → PASS.

- [ ] **Step 7: Commit**

```bash
git add server/src
git commit -m "feat(portal): client work portal links, visibility flags and public endpoint"
```

---

### Task 6: Portal — telas internas (card e visibilidade)

**Files:**
- Create: `client/src/features/works/portal.ts`, `client/src/features/works/portal.test.ts`
- Create: `client/src/features/works/WorkPortalCard.tsx`
- Modify: `client/src/features/works/types.ts` (`clientVisible` in file/diary types)
- Modify: `client/src/features/works/WorkDetailPage.tsx:445-495`
- Modify: `client/src/features/works/works.css`

**Interfaces:**
- Consumes: internal routes from Task 5.
- Produces:
  - `portalUrl(token: string, origin?: string): string` → `${origin}/acompanhar/${token}`.
  - `portalShareWhatsAppUrl(input: { companyName: string; workName: string; url: string }): string`.
  - `countVisible(work: { files: Array<{ clientVisible: boolean; diaryEntryId?: string | null }>; diaryEntries: Array<{ clientVisible: boolean }> }): { entries: number; documents: number }`.
  - Hooks: `usePortalStatus(workId)`, `useCreatePortal()`, `useUpdatePortal()`, `useRevokePortal()`, `useSetDiaryVisibility()`, `useSetFileVisibility()`.
  - `type PortalStatus = { active: false } | { active: true; showFinancial: boolean; createdAt: string; lastViewedAt: string | null }`.

- [ ] **Step 1: Write the failing test**

```ts
// client/src/features/works/portal.test.ts
import { describe, expect, it } from 'vitest'
import { countVisible, portalShareWhatsAppUrl, portalUrl } from './portal'

describe('portal helpers', () => {
  it('builds the public portal url', () => {
    expect(portalUrl('abc_123', 'https://app.cantrus.com.br')).toBe('https://app.cantrus.com.br/acompanhar/abc_123')
  })
  it('builds a WhatsApp share link', () => {
    const text = decodeURIComponent(portalShareWhatsAppUrl({ companyName: 'Reformas X', workName: 'Casa Ana', url: 'https://x/acompanhar/t' }).split('text=')[1])
    expect(text).toContain('Casa Ana')
    expect(text).toContain('https://x/acompanhar/t')
  })
  it('counts visible entries and standalone documents', () => {
    expect(countVisible({
      diaryEntries: [{ clientVisible: true }, { clientVisible: false }],
      files: [{ clientVisible: true, diaryEntryId: null }, { clientVisible: true, diaryEntryId: 'd1' }, { clientVisible: false, diaryEntryId: null }],
    })).toEqual({ entries: 1, documents: 1 })
  })
})
```

Run: `cd client && npx vitest run src/features/works/portal.test.ts` → FAIL (module missing).

- [ ] **Step 2: Implement `portal.ts`**

```ts
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/axios'

export type PortalStatus = { active: false } | { active: true; showFinancial: boolean; createdAt: string; lastViewedAt: string | null }

export function portalUrl(token: string, origin = window.location.origin): string {
  return `${origin}/acompanhar/${token}`
}

export function portalShareWhatsAppUrl(input: { companyName: string; workName: string; url: string }): string {
  const text = `Olá! Acompanhe a obra ${input.workName} pela ${input.companyName}: etapas, fotos e pagamentos neste link:\n${input.url}`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export function countVisible(work: { files: Array<{ clientVisible: boolean; diaryEntryId?: string | null }>; diaryEntries: Array<{ clientVisible: boolean }> }) {
  return {
    entries: work.diaryEntries.filter((entry) => entry.clientVisible).length,
    documents: work.files.filter((file) => file.clientVisible && !file.diaryEntryId).length,
  }
}

const statusKey = (workId: string) => ['works', workId, 'portal'] as const

export function usePortalStatus(workId: string) {
  return useQuery({ queryKey: statusKey(workId), queryFn: async () => (await api.get<PortalStatus>(`/works/${workId}/portal`)).data })
}
export function useCreatePortal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (workId: string) => (await api.post<{ token: string }>(`/works/${workId}/portal`)).data,
    onSuccess: (_d, workId) => qc.invalidateQueries({ queryKey: statusKey(workId) }),
  })
}
export function useUpdatePortal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ workId, showFinancial }: { workId: string; showFinancial: boolean }) => (await api.patch(`/works/${workId}/portal`, { showFinancial })).data,
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: statusKey(v.workId) }),
  })
}
export function useRevokePortal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (workId: string) => { await api.delete(`/works/${workId}/portal`) },
    onSuccess: (_d, workId) => qc.invalidateQueries({ queryKey: statusKey(workId) }),
  })
}
export function useSetDiaryVisibility() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ workId, entryId, clientVisible }: { workId: string; entryId: string; clientVisible: boolean }) => (await api.patch(`/works/${workId}/diary/${entryId}`, { clientVisible })).data,
    onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: ['works', v.workId] }),
  })
}
export function useSetFileVisibility() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ workId, fileId, clientVisible }: { workId: string; fileId: string; clientVisible: boolean }) => (await api.patch(`/works/${workId}/files/${fileId}`, { clientVisible })).data,
    onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: ['works', v.workId] }),
  })
}
```

Before writing hooks, read `hooks.ts` `invalidateWorkQueries` and use it instead of the raw `['works', workId]` key if it covers the detail query.

Run the test → PASS.

- [ ] **Step 3: `WorkPortalCard.tsx`**

Props: `{ workId: string; workName: string; companyName: string; canEdit: boolean; visible: { entries: number; documents: number } }`. Behavior:
- `usePortalStatus(workId)`.
- `const [freshUrl, setFreshUrl] = useState<string | null>(null)` — set from `useCreatePortal` result via `portalUrl(token)`.
- Inactive: paragraph "Crie um link para o cliente acompanhar etapas, fotos e pagamentos. Só aparece o que você marcar como visível." + button "Gerar link" (if `canEdit`).
- `freshUrl`: read-only input with the URL (`aria-label="Link do portal do cliente"`), buttons "Copiar link" (`navigator.clipboard.writeText`) and `<a>` "Mandar no WhatsApp" (`portalShareWhatsAppUrl`), note "Guarde ou envie agora. Por segurança o link completo não fica salvo; para enviar de novo, gere outro."
- Active: "Ativo desde dd/mm/aaaa" and "Visto pelo cliente em dd/mm/aaaa hh:mm" or "Ainda não acessado"; checkbox `Mostrar pagamentos ao cliente` bound to `showFinancial` (calls `useUpdatePortal`); buttons "Gerar novo link" and "Revogar link" (revoke uses existing `useConfirm` because it breaks the client's link — this is not a low-risk action).
- Always: `{visible.entries} registros e {visible.documents} documentos visíveis ao cliente`.
- Wrap in `<WorkSection name="portal" title="Portal do cliente" ...>` like siblings so it gets a region role and collapses consistently.

- [ ] **Step 4: Visibility toggles in `WorkDetailPage.tsx`**

- Render `<WorkPortalCard ... />` before the files section, passing `countVisible(work)`.
- Files section: change description to "Contratos, projetos, comprovantes e fotos. Marque o olho para mostrar no portal do cliente." For files without `diaryEntryId`, add in `.works-file__actions` (when `canEdit`) a button:

```tsx
<button type="button" className={`works-visibility-toggle${file.clientVisible ? ' is-on' : ''}`} aria-pressed={file.clientVisible} aria-label={file.clientVisible ? `Ocultar ${file.originalName} do cliente` : `Mostrar ${file.originalName} ao cliente`} onClick={() => setFileVisibility.mutate({ workId: work.id, fileId: file.id, clientVisible: !file.clientVisible })} disabled={setFileVisibility.isPending}>
  <EyeIcon open={file.clientVisible} /> {file.clientVisible ? 'Visível ao cliente' : 'Oculto do cliente'}
</button>
```

- Diary entries: same button inside `.works-diary-entry__date` for each entry, with labels "Mostrar registro ao cliente"/"Ocultar registro do cliente".
- `EyeIcon`: small inline SVG component in the same file (`aria-hidden="true"`, 16px, `currentColor`), open eye vs eye with slash.
- On mutation error: toast "Não foi possível alterar a visibilidade" (use the page's existing toast store). The refetch after `onSettled` reverts the UI if the server rejected.
- Add `clientVisible: boolean` (and `diaryEntryId?: string | null` if missing) to the file and diary entry types in `types.ts`.

`works.css`: `.works-visibility-toggle` as a compact secondary button; `.is-on` uses the success/green token with text; never color-only (text label is always present).

- [ ] **Step 5: Run checks**

Run: `cd client && npm run test && npm run lint && npm run build`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add client/src/features/works
git commit -m "feat(portal): portal card and client visibility toggles on work detail"
```

---

### Task 7: Página pública do portal

**Files:**
- Create: `client/src/pages/public/PublicWorkPortalPage.tsx`
- Create: `client/src/pages/public/public-work-portal.css`
- Create: `client/src/pages/public/publicWorkPortal.ts`, `client/src/pages/public/publicWorkPortal.test.ts`
- Modify: `client/src/router/index.tsx` (route `/acompanhar/$token`)

**Interfaces:**
- Consumes: `GET /public/work-portal/:token` (`PublicWorkPortal` from Task 5), `PixDialog` + `pixQrDataUrl` (Task 4), `publicApi`, `config.apiBaseUrl`.
- Produces: `type PublicWorkPortal` (client copy of the server shape), `absoluteFileUrl(path: string, base: string): string`, `stageStatusLabel(status)`, `workStatusLabel(status)`, `paymentStatusLabel(status)`.

- [ ] **Step 1: Write the failing test**

```ts
// client/src/pages/public/publicWorkPortal.test.ts
import { describe, expect, it } from 'vitest'
import { absoluteFileUrl, paymentStatusLabel, stageStatusLabel, workStatusLabel } from './publicWorkPortal'

describe('public work portal helpers', () => {
  it('joins api base and relative file path without double slashes', () => {
    expect(absoluteFileUrl('/public/work-files/t', 'https://api.x.com/')).toBe('https://api.x.com/public/work-files/t')
    expect(absoluteFileUrl('/public/work-files/t', 'https://api.x.com')).toBe('https://api.x.com/public/work-files/t')
  })
  it('labels statuses in Portuguese', () => {
    expect(stageStatusLabel('COMPLETED')).toBe('Concluída')
    expect(stageStatusLabel('IN_PROGRESS')).toBe('Em andamento')
    expect(stageStatusLabel('PENDING')).toBe('A fazer')
    expect(workStatusLabel('PAUSED')).toBe('Pausada')
    expect(paymentStatusLabel('OVERDUE')).toBe('Vencida')
    expect(paymentStatusLabel('PAID')).toBe('Paga')
    expect(paymentStatusLabel('PENDING')).toBe('Em aberto')
  })
})
```

Run → FAIL.

- [ ] **Step 2: Implement helpers `publicWorkPortal.ts`**

```ts
import { publicApi } from '@/lib/publicApi'

export type PublicWorkPortal = {
  organization: { name: string; logoUrl: string | null; phone: string | null; email: string | null }
  work: { name: string; address: string | null; status: 'PLANNING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED'; plannedStartAt: string | null; plannedEndAt: string | null }
  progress: { completedStages: number; totalStages: number; percent: number }
  stages: Array<{ name: string; status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'; dueDate: string | null; completedAt: string | null }>
  diary: Array<{ id: string; happenedAt: string; body: string; photos: Array<{ url: string; name: string }> }>
  documents: Array<{ url: string; name: string; category: string; createdAt: string }>
  changeOrders: Array<{ title: string; amount: number; additionalDays: number; status: 'SHARED' | 'ACCEPTED' | 'REJECTED'; decidedAt: string | null }>
  payments: null | Array<{ kind: 'SALE' | 'INSTALLMENT'; label: string; dueDate: string | null; amount: number; remainingAmount: number; status: 'PENDING' | 'PAID' | 'OVERDUE'; pix: { payload: string } | null }>
}

export async function getPublicWorkPortal(token: string): Promise<PublicWorkPortal> {
  return (await publicApi.get<PublicWorkPortal>(`/public/work-portal/${encodeURIComponent(token)}`)).data
}

export const absoluteFileUrl = (path: string, base: string) => `${base.replace(/\/+$/, '')}${path}`
export const brDate = (iso: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—')

export const stageStatusLabel = (s: PublicWorkPortal['stages'][number]['status']) => ({ PENDING: 'A fazer', IN_PROGRESS: 'Em andamento', COMPLETED: 'Concluída' })[s]
export const workStatusLabel = (s: PublicWorkPortal['work']['status']) => ({ PLANNING: 'Em planejamento', IN_PROGRESS: 'Em andamento', PAUSED: 'Pausada', COMPLETED: 'Concluída' })[s]
export const paymentStatusLabel = (s: 'PENDING' | 'PAID' | 'OVERDUE') => ({ PENDING: 'Em aberto', PAID: 'Paga', OVERDUE: 'Vencida' })[s]
export const changeOrderStatusLabel = (s: 'SHARED' | 'ACCEPTED' | 'REJECTED') => ({ SHARED: 'Aguardando sua decisão', ACCEPTED: 'Aceito', REJECTED: 'Recusado' })[s]
```

Run → PASS.

- [ ] **Step 3: Page component**

`PublicWorkPortalPage.tsx` — `useParams({ from: '/acompanhar/$token' })`, `useQuery({ queryKey: ['public-work-portal', token], queryFn: () => getPublicWorkPortal(token), retry: false })`. Render inside `<main className="work-portal">`:

1. Loading: `<p>Carregando acompanhamento…</p>`.
2. Error: `<h1>Link indisponível</h1><p>Este link não está mais ativo. Peça um novo para a empresa responsável.</p>`.
3. `<header className="work-portal__company">` logo (`<img alt="">` when present), company name, phone as `tel:` link, email as `mailto:`.
4. `<section aria-labelledby="wp-work">` name (`h1`), address, `Status: {workStatusLabel}`, `Previsão: {brDate(start)} a {brDate(end)}`.
5. Progress: `<div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Andamento da obra">` + visible text `{percent}% · {completed} de {total} etapas concluídas`.
6. Stages list `<ol>` with name, status text badge, due/completed date.
7. Diary timeline (`h2` "Atualizações"): each entry `<article>` with `<time>`, body (`white-space: pre-line`), photos grid of `<button>` thumbnails → opens lightbox. Lightbox: fixed overlay `role="dialog" aria-modal="true" aria-label="Foto"`, `<img>` full size, buttons "Anterior", "Próxima", "Fechar"; keyboard `Esc` closes, `ArrowLeft/Right` navigate; focus moves to "Fechar" on open and back to the thumbnail on close.
8. Documents list with `<a href target="_blank" rel="noreferrer">` and category text.
9. Change orders: title, `formatCurrency(amount)`, `+N dias`, status text. For `SHARED` add "Use o link de aprovação enviado pela empresa."
10. Payments (only if `payments !== null`): table-like list: label, due date, amount, remaining, status text; for items with `pix`, a button "Pagar com Pix" opening `<PixDialog pix={{ payload, label, amount: remainingAmount, dueDate, companyName: organization.name }} showWhatsApp={false} onClose=... />`. If some open payment has `pix === null`: note "Combine o pagamento com {organization.name}."
11. Empty state when `diary`, `documents`, `stages` are all empty: "A empresa ainda não publicou atualizações."
12. Footer small text: "Página de acompanhamento gerada pelo Cantrus."

All image/document URLs through `absoluteFileUrl(url, config.apiBaseUrl)`. Use `formatCurrency` from `@/lib/format`.

`public-work-portal.css`: single column, `max-width: 760px`, 16px side padding, 16px base font, cards with `--color-surface` background and existing tokens from `client/src/styles/tokens.scss`/`index.css`; progress bar 12px high; photo grid `repeat(auto-fill, minmax(96px, 1fr))`; focus-visible outline 3px; `@media (prefers-reduced-motion: reduce)` disables transitions; no horizontal scroll at 390px.

- [ ] **Step 4: Route**

`router/index.tsx`:

```ts
import { PublicWorkPortalPage } from '@/pages/public/PublicWorkPortalPage'

const publicWorkPortalRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/acompanhar/$token',
  component: PublicWorkPortalPage,
})
```

Add `publicWorkPortalRoute` next to `publicChangeOrderRoute` in the route tree. Check whether `vercel.json` rewrites all paths to `index.html` (it does for SPA; verify the 72-byte file covers `/acompanhar/*`).

- [ ] **Step 5: Run checks**

Run: `cd client && npm run test && npm run lint && npm run build`
Expected: PASS.

- [ ] **Step 6: Manual check**

Run dev servers (`start.sh` or `npm run dev` in server and client), create link on a seeded work, open `/acompanhar/<token>` with DevTools at 390×844: no horizontal scroll, lightbox works by keyboard, Pix dialog copies code.

- [ ] **Step 7: Commit**

```bash
git add client/src/pages/public client/src/router/index.tsx
git commit -m "feat(portal): public client work portal page"
```

---

### Task 8: E2E e verificação final

**Files:**
- Create: `e2e/specs/work-portal.spec.ts`

**Interfaces:**
- Consumes: fixtures `adminPage`, `acceptedQuote` from `e2e/fixtures/index.ts` (read it first to confirm the accepted quote creates a sale with installments; if it creates a lump-sum sale, the Pix receivable is the `SALE` row — adapt the row selector accordingly).

- [ ] **Step 1: Write the spec**

```ts
import { test, expect } from '../fixtures/index'

test.describe('Pix e portal do cliente', () => {
  test('configura Pix, publica diário, gera portal e revoga', async ({ adminPage: page, acceptedQuote, browser }) => {
    test.setTimeout(120000)
    await page.goto('/settings/organization')
    const pix = page.getByRole('region', { name: 'Recebimento por Pix' })
    await pix.getByLabel('Tipo de chave').selectOption({ label: 'E-mail' })
    await pix.getByLabel('Chave Pix').fill('financeiro@e2e.test')
    await pix.getByLabel('Nome do recebedor').fill('Empresa E2E')
    await pix.getByLabel('Cidade').fill('São Paulo')
    await expect(pix.getByText('O cliente vai ver: Empresa E2E · Sao Paulo')).toBeVisible()
    await pix.getByRole('button', { name: 'Salvar Pix' }).click()

    await page.goto('/finance')
    const row = page.locator('tr, article').filter({ hasText: acceptedQuote.clientName }).first()
    await row.getByRole('button', { name: 'Pix' }).click()
    const dialog = page.getByRole('dialog', { name: /Pix/ })
    await expect(dialog.getByRole('img', { name: 'QR Code Pix' })).toBeVisible()
    await expect(dialog.getByLabel('Pix copia e cola')).toHaveValue(/^000201.*br\.gov\.bcb\.pix.*6304[0-9A-F]{4}$/)
    await dialog.getByRole('button', { name: 'Fechar' }).click()

    await page.goto('/works')
    await page.locator('.works-list__row', { hasText: acceptedQuote.clientName }).getByRole('button', { name: 'Abrir' }).click()
    const diary = page.getByRole('region', { name: 'Diário da obra' })
    await diary.getByRole('button', { name: /Diário da obra/ }).click()
    await diary.getByLabel('Texto do diário').fill('Contrapiso concluído E2E')
    await diary.getByRole('button', { name: 'Registrar no diário' }).click()
    await diary.getByRole('button', { name: 'Mostrar registro ao cliente' }).first().click()
    await expect(diary.getByRole('button', { name: 'Ocultar registro do cliente' }).first()).toBeVisible()

    const portal = page.getByRole('region', { name: 'Portal do cliente' })
    await portal.getByRole('button', { name: /Portal do cliente/ }).click()
    await portal.getByRole('button', { name: 'Gerar link' }).click()
    const link = await portal.getByLabel('Link do portal do cliente').inputValue()

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const customer = await ctx.newPage()
    await customer.goto(link)
    await expect(customer.getByText('Contrapiso concluído E2E')).toBeVisible()
    await expect(customer.getByRole('progressbar', { name: 'Andamento da obra' })).toBeVisible()
    await customer.getByRole('button', { name: 'Pagar com Pix' }).first().click()
    await expect(customer.getByLabel('Pix copia e cola')).toHaveValue(/^000201/)
    expect(await customer.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    await portal.getByRole('button', { name: 'Revogar link' }).click()
    await page.getByRole('button', { name: /Revogar|Confirmar/ }).last().click()
    await customer.reload()
    await expect(customer.getByRole('heading', { name: 'Link indisponível' })).toBeVisible()
    await ctx.close()
  })
})
```

Confirm the real settings route path in `router/index.tsx` (`/settings/organization` is a guess — use the actual path of `OrganizationSettingsPage`) and that `WorkSection` toggles by a button containing its title (as the existing `works.spec.ts` does); adjust selectors to the established pattern.

- [ ] **Step 2: Run E2E**

Run (raiz, Docker ativo): `npm run e2e -- e2e/specs/work-portal.spec.ts`
Expected: PASS. Then full `npm run e2e` → PASS.

- [ ] **Step 3: Full verification**

Run:
```bash
cd server && npm test && npm run build
cd ../client && npm run test && npm run lint && npm run build
cd .. && npm audit --prefix client && npm audit --prefix server
```
Expected: all green; audit 0 vulnerabilities.

- [ ] **Step 4: Manual QR check**

Configure a real Pix key of the developer's own account in a dev org, open a receivable Pix, scan with a banking app, stop at confirmation screen: name, city and value match. Record result in the PR description.

- [ ] **Step 5: Commit**

```bash
git add e2e/specs/work-portal.spec.ts
git commit -m "test(e2e): cover Pix settings and client work portal"
```

---

## Spec coverage check

| Spec section | Task |
|---|---|
| 3.1 configuração Pix | 2 (server), 4 (UI) |
| 3.2 montagem payload | 1 |
| 3.3 saldo em aberto | 3 (`buildSaleReceivables`, partial-payment test) |
| 3.4 endpoints | 3 |
| 3.5 financeiro / PDF / modal | 4 |
| 4.1 dados | 5 |
| 4.2 endpoints internos | 5 (note: POST returns `{ token }`; client builds URL — same as change orders) |
| 4.3 endpoint público + proibições | 5 (leak test) |
| 4.4 interface interna | 6 |
| 4.5 página pública | 7 |
| 5 migração | 2, 5 |
| 6 testes | 1–8 |
