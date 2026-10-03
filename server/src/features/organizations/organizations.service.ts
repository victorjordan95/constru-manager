import type { PixKeyType } from '../../lib/pix';
import { prisma } from '../../lib/prisma';
import { recordAuditEvent } from '../../lib/audit';
import { hashPassword } from '../auth/auth.service';

export function listOrganizations() {
  return prisma.organization.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      users: {
        where: { role: 'ADMIN' },
        select: { id: true, email: true, isActive: true },
      },
      _count: { select: { users: true } },
    },
  });
}

export function createOrganization(name: string) {
  return prisma.organization.create({ data: { name } });
}

export async function updateOrganization(id: string, data: { name?: string; isActive?: boolean }) {
  const org = await prisma.organization.findUnique({ where: { id } });
  if (!org) return null;
  return prisma.organization.update({ where: { id }, data });
}

export async function createAdminForOrg(organizationId: string, email: string, password: string) {
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!org) return { error: 'ORG_NOT_FOUND' as const };

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return { error: 'EMAIL_TAKEN' as const };

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: { email, passwordHash, role: 'ADMIN', organizationId, isActive: true },
    select: { id: true, email: true, role: true, isActive: true, createdAt: true },
  });
  return { user };
}

const ORG_SETTINGS_SELECT = {
  id: true, name: true, logoUrl: true, address: true, email: true, phone: true, nextQuoteNumber: true,
  pixKeyType: true, pixKey: true, pixMerchantName: true, pixMerchantCity: true,
} as const;

export async function getCurrentOrg(organizationId: string) {
  return prisma.organization.findUnique({
    where: { id: organizationId },
    select: ORG_SETTINGS_SELECT,
  });
}

export async function updateOrgLogoUrl(id: string, logoUrl: string) {
  return prisma.organization.update({ where: { id }, data: { logoUrl } });
}

export async function updateOrgSettings(
  organizationId: string,
  data: { name?: string; address?: string; email?: string; phone?: string; nextQuoteNumber?: number;
    pixKeyType?: PixKeyType | null; pixKey?: string | null; pixMerchantName?: string | null; pixMerchantCity?: string | null },
  actorUserId?: string,
) {
  if (data.pixKeyType === undefined) {
    return prisma.organization.update({ where: { id: organizationId }, data, select: ORG_SETTINGS_SELECT });
  }
  // Trocar a chave redireciona pagamentos de clientes: registra quem mudou.
  return prisma.$transaction(async (tx) => {
    const org = await tx.organization.update({ where: { id: organizationId }, data, select: ORG_SETTINGS_SELECT });
    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: data.pixKey ? 'ORG_PIX_UPDATED' : 'ORG_PIX_REMOVED',
      entityType: 'Organization',
      entityId: organizationId,
      metadata: data.pixKey ? { pixKeyType: data.pixKeyType, pixKeyMasked: `***${data.pixKey.slice(-4)}` } : undefined,
    });
    return org;
  });
}
