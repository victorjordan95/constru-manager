import { Prisma } from '@prisma/client'

type AuditClient = Prisma.TransactionClient

export type AuditEventInput = {
  organizationId: string
  actorUserId?: string | null
  action: string
  entityType: string
  entityId: string
  metadata?: Prisma.InputJsonValue | null
}

export async function recordAuditEvent(tx: AuditClient, input: AuditEventInput): Promise<void> {
  await tx.auditEvent.create({
    data: {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: input.metadata ?? undefined,
    },
  })
}
