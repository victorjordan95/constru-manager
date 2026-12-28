import request from 'supertest'
import app from '../app'
import { prisma } from './prisma'
import { hashPassword, signAccessToken } from '../features/auth/auth.service'
import { parsePage, MAX_OFFSET } from './pagination'
import { receivablesQuerySchema } from '../features/finance/finance.types'

jest.setTimeout(60000)

const UNIQUE = `paginacao-${Date.now()}`
let organizationId: string
let token: string
const auth = () => ({ Authorization: `Bearer ${token}` })

beforeAll(async () => {
  organizationId = (await prisma.organization.create({ data: { name: `${UNIQUE} Org` } })).id
  const user = await prisma.user.create({
    data: { email: `${UNIQUE}@test.com`, passwordHash: await hashPassword('TestPass123!'), role: 'ADMIN', organizationId },
  })
  token = signAccessToken({ userId: user.id, role: 'ADMIN', organizationId, subscriptionStatus: 'active' })

  // Nomes repetidos de propósito: a paginação precisa de desempate estável.
  for (let i = 0; i < 7; i += 1) {
    await prisma.product.create({ data: { organizationId, name: `Produto ${i % 3}`, basePrice: 100, markupPercent: 0, finalPrice: 100 } })
    await prisma.client.create({ data: { organizationId, name: `Cliente ${i}`, taxId: `${UNIQUE}-${i}` } })
    await prisma.expense.create({ data: { organizationId, name: `Despesa ${i}`, amount: 100, dueDay: 1 } })
  }
  const client = await prisma.client.findFirstOrThrow({ where: { organizationId } })
  for (let i = 0; i < 4; i += 1) {
    await prisma.quote.create({ data: { organizationId, clientId: client.id, quoteNumber: 830000 + i } })
  }
})

afterAll(async () => {
  await prisma.quote.deleteMany({ where: { organizationId } })
  await prisma.expenseLog.deleteMany({ where: { expense: { organizationId } } })
  await prisma.expense.deleteMany({ where: { organizationId } })
  await prisma.client.deleteMany({ where: { organizationId } })
  await prisma.product.deleteMany({ where: { organizationId } })
  await prisma.auditEvent.deleteMany({ where: { organizationId } })
  await prisma.user.deleteMany({ where: { organizationId } })
  await prisma.organization.delete({ where: { id: organizationId } })
  await prisma.$disconnect()
})

const INVALID_CASES: Array<[string, Record<string, unknown>]> = [
  ['offset acima do teto', { offset: '100001' }],
  ['offset negativo', { offset: '-1' }],
  ['offset decimal', { offset: '1.5' }],
  ['string enorme', { offset: '9'.repeat(5000) }],
  ['11 dígitos', { offset: '10000000000' }],
  ['notação científica', { offset: '1e5' }],
  ['notação científica no limit', { limit: '1e2' }],
  ['array repetido', { offset: ['1', '2'] }],
  ['vazio', { offset: '' }],
  ['com espaço', { offset: ' 10' }],
  ['hexadecimal', { offset: '0x10' }],
  ['objeto', { offset: { a: '1' } }],
]

describe('parsePage', () => {
  it('sem parâmetros: sem página (lista completa)', () => {
    expect(parsePage({})).toEqual({ page: null })
  })
  it('teto de 200 e offset padrão 0', () => {
    expect(parsePage({ limit: '500' })).toEqual({ page: { take: 200, skip: 0 } })
    expect(parsePage({ offset: '3' })).toEqual({ page: { take: 200, skip: 3 } })
  })
  it('inválidos viram erro', () => {
    for (const q of [{ limit: '0' }, { limit: 'x' }, { offset: '-1' }, { limit: ['1', '2'] }]) {
      expect(parsePage(q)).toHaveProperty('error')
    }
  })
  it('offset no teto passa; acima do teto é recusado', () => {
    expect(MAX_OFFSET).toBe(100000)
    expect(parsePage({ offset: '100000' })).toEqual({ page: { take: 200, skip: 100000 } })
    expect(parsePage({ offset: '100001' })).toEqual({ error: 'offset must be at most 100000' })
  })
  it.each(INVALID_CASES)('rejeita %s', (_nome, q) => {
    expect(parsePage(q)).toHaveProperty('error')
  })
})

describe('receivablesQuerySchema (limit/offset)', () => {
  it('aceita os mesmos valores válidos e mantém o padrão', () => {
    expect(receivablesQuerySchema.parse({})).toMatchObject({ limit: 100 })
    expect(receivablesQuerySchema.parse({}).offset).toBeUndefined()
    expect(receivablesQuerySchema.parse({ limit: '50', offset: '100000' })).toMatchObject({ limit: 50, offset: 100000 })
  })
  it.each(INVALID_CASES)('rejeita %s', (_nome, q) => {
    expect(receivablesQuerySchema.safeParse(q).success).toBe(false)
  })
  it('limit acima de 200 continua recusado', () => {
    expect(receivablesQuerySchema.safeParse({ limit: '201' }).success).toBe(false)
  })
})

const ROUTE_INVALID: Array<[string, string]> = [
  ['offset acima do teto', 'limit=2&offset=100001'],
  ['offset negativo', 'offset=-1'],
  ['offset decimal', 'offset=1.5'],
  ['offset gigante', `offset=${'9'.repeat(5000)}`],
  ['notação científica', 'offset=1e5'],
  ['offset repetido', 'offset=1&offset=2'],
]

describe.each([
  ['/products', 7],
  ['/clients', 7],
  ['/kits', 0],
  ['/expenses', 7],
  ['/quotes', 4],
])('GET %s', (path, expectedTotal) => {
  it('sem parâmetros: array completo, sem cabeçalho de total', async () => {
    const res = await request(app).get(path).set(auth())
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body).toHaveLength(expectedTotal)
    expect(res.headers['x-total-count']).toBeUndefined()
  })

  it('páginas juntas reproduzem a lista completa, na mesma ordem de chave', async () => {
    const full = await request(app).get(path).set(auth())
    const pages: Array<{ id: string }> = []
    for (let offset = 0; offset < expectedTotal + 2; offset += 2) {
      const res = await request(app).get(`${path}?limit=2&offset=${offset}`).set(auth())
      expect(res.status).toBe(200)
      expect(res.headers['x-total-count']).toBe(String(expectedTotal))
      expect(res.body.length).toBeLessThanOrEqual(2)
      pages.push(...res.body)
    }
    expect(pages).toHaveLength(expectedTotal)
    expect(new Set(pages.map((r) => r.id)).size).toBe(expectedTotal)
    expect(new Set(pages.map((r) => r.id))).toEqual(new Set(full.body.map((r: { id: string }) => r.id)))
  })

  it('limit inválido devolve 400', async () => {
    const res = await request(app).get(`${path}?limit=0`).set(auth())
    expect(res.status).toBe(400)
  })

  it.each(ROUTE_INVALID)('%s devolve 400', async (_nome, qs) => {
    const res = await request(app).get(`${path}?${qs}`).set(auth())
    expect(res.status).toBe(400)
  })

  it('offset no teto ainda funciona (array vazio)', async () => {
    const res = await request(app).get(`${path}?limit=2&offset=100000`).set(auth())
    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
    expect(res.headers['x-offset']).toBe('100000')
  })
})

describe('GET /finance/receivables', () => {
  it.each(ROUTE_INVALID)('%s devolve 400', async (_nome, qs) => {
    const res = await request(app).get(`/finance/receivables?status=ALL&${qs}`).set(auth())
    expect(res.status).toBe(400)
  })

  it('offset no teto ainda funciona (array vazio)', async () => {
    const res = await request(app).get('/finance/receivables?status=ALL&limit=2&offset=100000').set(auth())
    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
  })
})

describe('CORS expõe os cabeçalhos de paginação', () => {
  it('Access-Control-Expose-Headers inclui X-Total-Count', async () => {
    const res = await request(app).get('/products?limit=1').set(auth()).set('Origin', process.env.CORS_ORIGIN ?? 'http://localhost:5173')
    expect(String(res.headers['access-control-expose-headers'] ?? '')).toContain('X-Total-Count')
  })
})
