import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'

let org: string, other: string, work: string, cost: string, receipt: string, photo: string, otherReceipt: string, admin: string, finance: string, actor: string
beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: 'Receipt test' } })).id
  other = (await prisma.organization.create({ data: { name: 'Other receipt test' } })).id
  for (const role of ['ADMIN', 'FINANCE'] as const) {
    const user = await prisma.user.create({ data: { organizationId: org, email: `${role}-${org}@receipt.test`, role, passwordHash: 'unused' } })
    const token = signAccessToken({ userId: user.id, organizationId: org, role, subscriptionStatus: null })
    if (role === 'ADMIN') { admin = token; actor = user.id } else finance = token
  }
  work = (await prisma.work.create({ data: { organizationId: org, name: 'Receipt work' } })).id
  cost = (await prisma.workCost.create({ data: { workId: work, description: 'Cimento', category: 'Material', amount: 500, requestKey: 'receipt-cost' } })).id
  for (const [organizationId, category] of [[org, 'RECEIPT'], [org, 'PHOTO'], [other, 'RECEIPT']] as const) {
    const workId = organizationId === org ? work : (await prisma.work.create({ data: { organizationId, name: 'Foreign' } })).id
    const file = await prisma.workFile.create({ data: { organizationId, workId, category, originalName: 'receipt.pdf', mimeType: 'application/pdf', sizeBytes: 10, storagePublicId: `test-${organizationId}-${category}`, storageResourceType: 'raw' } })
    if (organizationId !== org) otherReceipt = file.id
    else if (category === 'PHOTO') photo = file.id
    else receipt = file.id
  }
})
afterAll(async () => {
  const ids = [org, other].filter(Boolean)
  await prisma.work.deleteMany({ where: { organizationId: { in: ids } } })
  await prisma.auditEvent.deleteMany({ where: { organizationId: { in: ids } } })
  await prisma.user.deleteMany({ where: { organizationId: { in: ids } } })
  await prisma.organization.deleteMany({ where: { id: { in: ids } } })
  await prisma.$disconnect()
})
const link = (receiptFileId: string, token = admin) => request(app).patch(`/works/${work}/costs/${cost}/receipt`).set('Authorization', `Bearer ${token}`).send({ receiptFileId })
it('validates role, category, ownership and strict body before linking', async () => {
  expect((await link(receipt, finance)).status).toBe(403)
  expect((await link(photo)).status).toBe(400)
  expect((await link(otherReceipt)).status).toBe(400)
  expect((await link(receipt)).status).toBe(200)
  expect((await link(receipt)).status).toBe(200)
  expect(await prisma.auditEvent.count({ where: { organizationId: org, action: 'WORK_COST_RECEIPT_LINKED' } })).toBe(1)
  expect(await prisma.workCost.findUnique({ where: { id: cost } })).toMatchObject({ receiptFileId: receipt, status: 'COMMITTED', amount: 500 })
  const state = await request(app).get(`/pending/items/MISSING_RECEIPT/${cost}`).set('Authorization', `Bearer ${admin}`)
  expect(state.body.state).toBe('RESOLVED')
  await prisma.workFile.delete({ where: { id: receipt } })
  expect((await request(app).get(`/pending/items/MISSING_RECEIPT/${cost}`).set('Authorization', `Bearer ${admin}`)).body.state).toBe('OPEN')
})
it('freezes closed works and cancelled costs', async () => {
  await prisma.workFinancialClosure.create({ data: { workId: work, requestKey: 'test-close', snapshot: {}, createdByUserId: actor } })
  expect((await link(photo)).status).toBe(409)
  await prisma.workFinancialClosure.updateMany({ where: { workId: work }, data: { reopenedAt: new Date() } })
  await prisma.workCost.update({ where: { id: cost }, data: { status: 'CANCELLED' } })
  expect((await link(photo)).body.code).toBe('COST_CANCELLED')
})
