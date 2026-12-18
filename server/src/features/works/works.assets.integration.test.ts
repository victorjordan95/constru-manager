import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { hashPassword, signAccessToken } from '../auth/auth.service'

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

jest.mock('../../lib/work-assets', () => ({
  uploadWorkAssetBuffer: jest.fn().mockResolvedValue({
    publicId: 'work-assets/test/photo',
    resourceType: 'image',
    format: 'jpg',
  }),
  destroyWorkAsset: jest.fn().mockResolvedValue(undefined),
  getWorkAssetUrl: jest.fn(({ publicId }: { publicId: string }) => `https://assets.example.test/${publicId}`),
}))

jest.setTimeout(30000)

const UNIQUE = `p7-assets-${Date.now()}`
let organizationId: string
let otherOrganizationId: string
let workId: string
let saleId: string
let adminToken: string
let salesToken: string
let financeToken: string
let otherAdminToken: string

beforeAll(async () => {
  const [organization, otherOrganization] = await Promise.all([
    prisma.organization.create({ data: { name: `Assets Org ${UNIQUE}` } }),
    prisma.organization.create({ data: { name: `Assets Other Org ${UNIQUE}` } }),
  ])
  organizationId = organization.id
  otherOrganizationId = otherOrganization.id
  const passwordHash = await hashPassword('TestPass123!')
  const users = await prisma.user.createManyAndReturn({
    data: [
      { email: `${UNIQUE}-admin@test.com`, passwordHash, role: 'ADMIN', organizationId },
      { email: `${UNIQUE}-sales@test.com`, passwordHash, role: 'SALES', organizationId },
      { email: `${UNIQUE}-finance@test.com`, passwordHash, role: 'FINANCE', organizationId },
      { email: `${UNIQUE}-other@test.com`, passwordHash, role: 'ADMIN', organizationId: otherOrganizationId },
    ],
    select: { id: true, email: true, role: true },
  })
  const byEmail = Object.fromEntries(users.map((user) => [user.email, user]))
  const token = (email: string, orgId: string) => signAccessToken({ userId: byEmail[email].id, role: byEmail[email].role, organizationId: orgId, subscriptionStatus: null })
  adminToken = token(`${UNIQUE}-admin@test.com`, organizationId)
  salesToken = token(`${UNIQUE}-sales@test.com`, organizationId)
  financeToken = token(`${UNIQUE}-finance@test.com`, organizationId)
  otherAdminToken = token(`${UNIQUE}-other@test.com`, otherOrganizationId)

  const client = await prisma.client.create({ data: { name: `${UNIQUE} Client`, organizationId, taxId: `${UNIQUE}-tax` } })
  const quote = await prisma.quote.create({ data: { quoteNumber: 891, name: 'Fotos de obra', clientId: client.id, organizationId, status: 'ACCEPTED' } })
  const sale = await prisma.sale.create({ data: { quoteId: quote.id, paymentType: 'LUMP_SUM', total: 88000 } })
  saleId = sale.id
  const work = await prisma.work.create({ data: { organizationId, saleId: sale.id, name: 'Fotos de obra', status: 'IN_PROGRESS' } })
  workId = work.id
})

afterAll(async () => {
  await prisma.auditEvent.deleteMany({ where: { organizationId: { in: [organizationId, otherOrganizationId] } } })
  await prisma.work.deleteMany({ where: { id: workId } })
  await prisma.sale.delete({ where: { id: saleId } }).catch(() => undefined)
  const client = await prisma.client.findFirst({ where: { name: `${UNIQUE} Client` }, select: { id: true } })
  if (client) {
    await prisma.quote.deleteMany({ where: { clientId: client.id } })
    await prisma.client.delete({ where: { id: client.id } })
  }
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } })
  await prisma.organization.deleteMany({ where: { id: { in: [organizationId, otherOrganizationId] } } })
  await prisma.$disconnect()
})

describe('work files and diary API', () => {
  it('allows SALES to upload a categorized file and returns protected metadata', async () => {
    const response = await request(app)
      .post(`/works/${workId}/files`)
      .set('Authorization', `Bearer ${salesToken}`)
      .attach('file', jpeg, { filename: 'vistoria.jpg', contentType: 'image/jpeg' })
      .field('category', 'PHOTO')
      .field('description', 'Antes da demolição')

    expect(response.status).toBe(201)
    expect(response.body).toMatchObject({
      originalName: 'vistoria.jpg',
      category: 'PHOTO',
      mimeType: 'image/jpeg',
      downloadUrl: 'https://assets.example.test/work-assets/test/photo',
    })
  })

  it('rejects an unsupported file type with a stable validation code', async () => {
    const response = await request(app)
      .post(`/works/${workId}/files`)
      .set('Authorization', `Bearer ${salesToken}`)
      .attach('file', Buffer.from('executable'), { filename: 'malware.exe', contentType: 'application/x-msdownload' })
      .field('category', 'OTHER')

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('FILE_TYPE_INVALID')
  })

  it('rejects an invalid category before sending the asset to storage', async () => {
    const response = await request(app)
      .post(`/works/${workId}/files`)
      .set('Authorization', `Bearer ${salesToken}`)
      .attach('file', jpeg, { filename: 'vistoria.jpg', contentType: 'image/jpeg' })
      .field('category', 'UNSUPPORTED')

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('INVALID_CATEGORY')
  })

  it('rejects an upload without a file', async () => {
    const response = await request(app)
      .post(`/works/${workId}/files`)
      .set('Authorization', `Bearer ${salesToken}`)
      .field('category', 'PHOTO')

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('FILE_REQUIRED')
  })

  it('rejects a file above the 10 MB limit', async () => {
    const response = await request(app)
      .post(`/works/${workId}/files`)
      .set('Authorization', `Bearer ${salesToken}`)
      .attach('file', Buffer.alloc(10 * 1024 * 1024 + 1), { filename: 'large.pdf', contentType: 'application/pdf' })
      .field('category', 'PROJECT')

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('FILE_TOO_LARGE')
  })

  it('allows FINANCE to read files but not upload them', async () => {
    const list = await request(app)
      .get(`/works/${workId}/files`)
      .set('Authorization', `Bearer ${financeToken}`)
    expect(list.status).toBe(200)

    const upload = await request(app)
      .post(`/works/${workId}/files`)
      .set('Authorization', `Bearer ${financeToken}`)
      .attach('file', jpeg, { filename: 'finance.jpg', contentType: 'image/jpeg' })
      .field('category', 'PHOTO')
    expect(upload.status).toBe(403)
  })

  it('does not expose another organization work files', async () => {
    const response = await request(app)
      .get(`/works/${workId}/files`)
      .set('Authorization', `Bearer ${otherAdminToken}`)
    expect(response.status).toBe(404)
  })

  it('creates a dated diary entry and includes it in the work detail', async () => {
    const create = await request(app)
      .post(`/works/${workId}/diary`)
      .set('Authorization', `Bearer ${salesToken}`)
      .field('body', 'A equipe iniciou a preparação do ambiente.')
      .field('happenedAt', '2026-09-04T00:00:00.000Z')

    expect(create.status).toBe(201)
    expect(create.body).toMatchObject({
      body: 'A equipe iniciou a preparação do ambiente.',
      happenedAt: '2026-09-04T00:00:00.000Z',
    })

    const detail = await request(app)
      .get(`/works/${workId}`)
      .set('Authorization', `Bearer ${financeToken}`)
    expect(detail.status).toBe(200)
    expect(detail.body.diaryEntries[0]).toMatchObject({ body: 'A equipe iniciou a preparação do ambiente.' })
  })

  it('creates a diary entry with photo metadata and rejects an empty entry', async () => {
    const create = await request(app)
      .post(`/works/${workId}/diary`)
      .set('Authorization', `Bearer ${salesToken}`)
      .field('body', 'Foto da instalação hidráulica.')
      .field('happenedAt', '2026-09-03T00:00:00.000Z')
      .attach('photos', png, { filename: 'hidraulica.png', contentType: 'image/png' })

    expect(create.status).toBe(201)
    expect(create.body.files).toHaveLength(1)
    expect(create.body.files[0]).toMatchObject({ originalName: 'hidraulica.png', category: 'PHOTO' })

    const empty = await request(app)
      .post(`/works/${workId}/diary`)
      .set('Authorization', `Bearer ${salesToken}`)
      .field('happenedAt', '2026-09-03T00:00:00.000Z')
    expect(empty.status).toBe(400)
    expect(empty.body.code).toBe('DIARY_BODY_REQUIRED')
  })
})

describe('upload memory limits', () => {
  const { uploadWorkAssetBuffer } = jest.requireMock('../../lib/work-assets') as { uploadWorkAssetBuffer: jest.Mock }
  const bigPng = (bytes: number) => Buffer.concat([png, Buffer.alloc(bytes - png.length)])

  function diary() {
    return request(app)
      .post(`/works/${workId}/diary`)
      .set('Authorization', `Bearer ${salesToken}`)
      .field('body', 'Visita com muitas fotos.')
      .field('happenedAt', '2026-09-05T00:00:00.000Z')
  }

  it('still accepts the 10 photos the screen allows', async () => {
    let req = diary()
    for (let i = 0; i < 10; i += 1) req = req.attach('photos', png, { filename: `foto-${i}.png`, contentType: 'image/png' })
    const response = await req

    expect(response.status).toBe(201)
    expect(response.body.files).toHaveLength(10)
  })

  it('rejects an 11th photo', async () => {
    let req = diary()
    for (let i = 0; i < 11; i += 1) req = req.attach('photos', png, { filename: `foto-${i}.png`, contentType: 'image/png' })
    const response = await req

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('FILE_UPLOAD_LIMIT')
  })

  it('rejects photos that are each under 10 MB but together exceed 40 MB, without uploading any', async () => {
    let req = diary()
    for (let i = 0; i < 5; i += 1) req = req.attach('photos', bigPng(9 * 1024 * 1024), { filename: `grande-${i}.png`, contentType: 'image/png' })
    const response = await req

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('FILE_UPLOAD_LIMIT')
    expect(uploadWorkAssetBuffer).not.toHaveBeenCalled()
  })

  it('rejects a non-image diary photo during the upload, before reading the entry', async () => {
    const response = await request(app)
      .post(`/works/${workId}/diary`)
      .set('Authorization', `Bearer ${salesToken}`)
      .attach('photos', Buffer.alloc(1024), { filename: 'planta.pdf', contentType: 'application/pdf' })
      .field('body', 'Planta enviada como foto.')
      .field('happenedAt', '2026-09-05T00:00:00.000Z')

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('INVALID_DIARY_PHOTO')
  })

  it('rejects an unsupported work file type before looking up the work', async () => {
    // Antes o arquivo inteiro ia para a memória e só depois a obra era procurada (404).
    const response = await request(app)
      .post('/works/obra-inexistente/files')
      .set('Authorization', `Bearer ${salesToken}`)
      .attach('file', Buffer.alloc(1024), { filename: 'malware.exe', contentType: 'application/x-msdownload' })
      .field('category', 'OTHER')

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('FILE_TYPE_INVALID')
  })
})
