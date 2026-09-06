import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { hashPassword, signAccessToken } from '../auth/auth.service'

jest.setTimeout(30000)

const UNIQUE = `p7-works-${Date.now()}`
let organizationId: string
let otherOrganizationId: string
let workId: string
let saleId: string
let stageAId: string
let stageBId: string
let templateId: string
let adminToken: string
let salesToken: string
let financeToken: string
let otherAdminToken: string

beforeAll(async () => {
  const [organization, otherOrganization] = await Promise.all([
    prisma.organization.create({ data: { name: `Works Org ${UNIQUE}` } }),
    prisma.organization.create({ data: { name: `Works Other Org ${UNIQUE}` } }),
  ])
  organizationId = organization.id
  otherOrganizationId = otherOrganization.id
  const passwordHash = await hashPassword('TestPass123!')
  await prisma.user.createMany({
    data: [
      { email: `${UNIQUE}-admin@test.com`, passwordHash, role: 'ADMIN', organizationId },
      { email: `${UNIQUE}-sales@test.com`, passwordHash, role: 'SALES', organizationId },
      { email: `${UNIQUE}-finance@test.com`, passwordHash, role: 'FINANCE', organizationId },
      { email: `${UNIQUE}-other@test.com`, passwordHash, role: 'ADMIN', organizationId: otherOrganizationId },
    ],
  })
  const users = await prisma.user.findMany({ where: { email: { startsWith: UNIQUE } }, select: { id: true, email: true, role: true } })
  const byEmail = Object.fromEntries(users.map((user) => [user.email, user]))
  const token = (email: string, orgId: string) => signAccessToken({ userId: byEmail[email].id, role: byEmail[email].role, organizationId: orgId, subscriptionStatus: null })
  adminToken = token(`${UNIQUE}-admin@test.com`, organizationId)
  salesToken = token(`${UNIQUE}-sales@test.com`, organizationId)
  financeToken = token(`${UNIQUE}-finance@test.com`, organizationId)
  otherAdminToken = token(`${UNIQUE}-other@test.com`, otherOrganizationId)

  const client = await prisma.client.create({ data: { name: `${UNIQUE} Client`, organizationId, taxId: `${UNIQUE}-tax` } })
  const quote = await prisma.quote.create({ data: { quoteNumber: 781, name: 'Reforma Centro', clientId: client.id, organizationId, status: 'ACCEPTED' } })
  const sale = await prisma.sale.create({ data: { quoteId: quote.id, paymentType: 'LUMP_SUM', total: 150000 } })
  const work = await prisma.work.create({
    data: {
      organizationId,
      saleId: sale.id,
      name: 'Reforma Centro',
      status: 'IN_PROGRESS',
      plannedStartAt: new Date('2026-09-01T00:00:00.000Z'),
      plannedEndAt: new Date('2026-09-20T00:00:00.000Z'),
    },
  })
  workId = work.id
  saleId = sale.id
  const [stageA, stageB] = await Promise.all([
    prisma.workStage.create({ data: { workId, name: 'Preparação', order: 0, status: 'COMPLETED', completedAt: new Date('2026-09-02T00:00:00.000Z') } }),
    prisma.workStage.create({ data: { workId, name: 'Execução', order: 1, status: 'IN_PROGRESS', dueDate: new Date('2026-09-03T00:00:00.000Z') } }),
  ])
  stageAId = stageA.id
  stageBId = stageB.id
})

afterAll(async () => {
  await prisma.auditEvent.deleteMany({ where: { organizationId: { in: [organizationId, otherOrganizationId] } } })
  await prisma.workTemplate.deleteMany({ where: { organizationId } })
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

describe('works API', () => {
  it('preserves completion time when editing an already completed stage', async () => {
    const response = await request(app)
      .patch(`/works/${workId}/stages/${stageAId}`)
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ name: 'Preparação revisada', responsibleUserId: null, dueDate: null, status: 'COMPLETED' })
    expect(response.status).toBe(200)
    expect(response.body.completedAt).toBe('2026-09-02T00:00:00.000Z')
  })

  it('lists work progress, next stage and overdue state for FINANCE', async () => {
    const response = await request(app)
      .get('/works?search=Centro&status=IN_PROGRESS')
      .set('Authorization', `Bearer ${financeToken}`)

    expect(response.status).toBe(200)
    expect(response.body).toHaveLength(1)
    expect(response.body[0]).toMatchObject({
      clientName: `${UNIQUE} Client`,
      total: 150000,
      progress: 50,
      overdue: true,
      nextStage: { id: stageBId, name: 'Execução' },
    })
  })

  it('hides a work from another organization', async () => {
    const response = await request(app)
      .get(`/works/${workId}`)
      .set('Authorization', `Bearer ${otherAdminToken}`)
    expect(response.status).toBe(404)
  })

  it('allows SALES to add, reorder and complete stages but not templates', async () => {
    const createStage = await request(app)
      .post(`/works/${workId}/stages`)
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ name: 'Entrega', dueDate: null })
    expect(createStage.status).toBe(201)
    const stageCId = createStage.body.id as string

    const reorder = await request(app)
      .patch(`/works/${workId}/stages/reorder`)
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ stageIds: [stageBId, stageAId, stageCId] })
    expect(reorder.status).toBe(200)

    const complete = await request(app)
      .patch(`/works/${workId}/stages/${stageBId}`)
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ name: 'Execução', responsibleUserId: null, dueDate: '2026-09-03T00:00:00.000Z', status: 'COMPLETED' })
    expect(complete.status).toBe(200)
    expect(complete.body.status).toBe('COMPLETED')

    const forbidden = await request(app)
      .post('/works/templates')
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ name: 'Modelo bloqueado', stages: [{ name: 'Etapa 1', defaultDays: 1 }] })
    expect(forbidden.status).toBe(403)
  })

  it('creates a template, applies its stages and records a note', async () => {
    const template = await request(app)
      .post('/works/templates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Reforma padrão', stages: [{ name: 'Vistoria', defaultDays: 2 }, { name: 'Entrega', defaultDays: 10 }] })
    expect(template.status).toBe(201)
    templateId = template.body.id

    const applied = await request(app)
      .post(`/works/${workId}/templates/${templateId}/apply`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(applied.status).toBe(200)

    const note = await request(app)
      .post(`/works/${workId}/notes`)
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ body: 'Cliente confirmou a vistoria.' })
    expect(note.status).toBe(201)

    const detail = await request(app)
      .get(`/works/${workId}`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(detail.status).toBe(200)
    expect(detail.body.stages.map((stage: { name: string }) => stage.name)).toEqual(expect.arrayContaining(['Vistoria', 'Entrega']))
    expect(detail.body.notes[0].body).toBe('Cliente confirmou a vistoria.')
    expect(detail.body.history).toEqual(expect.arrayContaining([expect.objectContaining({ action: 'WORK_NOTE_CREATED' })]))
  })
})
