import { prisma } from '../../lib/prisma'
import { CreateClauseInput, UpdateClauseInput } from './clauses.types'

export function listClauses(organizationId: string) {
  return prisma.clause.findMany({
    where: { organizationId, isActive: true },
    orderBy: { order: 'asc' },
  })
}

export function createClause(data: CreateClauseInput & { organizationId: string }) {
  return prisma.clause.create({ data })
}

export async function updateClause(id: string, organizationId: string, data: UpdateClauseInput) {
  const existing = await prisma.clause.findFirst({ where: { id, organizationId, isActive: true } })
  if (!existing) return null
  return prisma.clause.update({ where: { id, organizationId }, data })
}

export async function deleteClause(id: string, organizationId: string): Promise<boolean> {
  const existing = await prisma.clause.findFirst({ where: { id, organizationId, isActive: true } })
  if (!existing) return false
  await prisma.clause.update({ where: { id, organizationId }, data: { isActive: false } })
  return true
}
