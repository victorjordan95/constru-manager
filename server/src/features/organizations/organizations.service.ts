import type { PixKeyType } from '../../lib/pix';
import { prisma } from '../../lib/prisma';
import { recordAuditEvent } from '../../lib/audit';
import { hashPassword } from '../auth/auth.service';
import { isExcludedName } from './organizations.activation';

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

/**
 * Self-signups of the last `days` days by campaign source. Organizations created
 * by the platform admin have no Stripe customer and are left out, and so are
 * internal test organizations (see organizations.activation.ts).
 */
export async function signupFunnel(days: number, now = new Date()) {
  const rows = await prisma.organization.findMany({
    where: { stripeCustomerId: { not: null }, createdAt: { gte: new Date(now.getTime() - days * 86400000) } },
    select: {
      name: true,
      signupSource: true,
      subscriptionStatus: true,
      _count: { select: { quotes: true, works: true, users: true } },
      quotes: { where: { publicLinks: { some: {} } }, select: { id: true }, take: 1 },
    },
  });
  const empty = () => ({ signups: 0, trialStarted: 0, firstWork: 0, firstQuote: 0, sentQuote: 0, secondUser: 0, paying: 0 });
  const total = empty();
  const sources = new Map<string, ReturnType<typeof empty>>();
  for (const row of rows) {
    if (isExcludedName(row.name)) continue;
    const source = row.signupSource ?? 'direto';
    const bucket = sources.get(source) ?? empty();
    sources.set(source, bucket);
    for (const counts of [total, bucket]) {
      counts.signups++;
      // 'incomplete' and 'incomplete_expired' never got to the trial.
      if (row.subscriptionStatus && !row.subscriptionStatus.startsWith('incomplete')) counts.trialStarted++;
      if (row._count.works) counts.firstWork++;
      if (row._count.quotes) counts.firstQuote++;
      if (row.quotes.length) counts.sentQuote++;
      if (row._count.users >= 2) counts.secondUser++;
      if (row.subscriptionStatus === 'active') counts.paying++;
    }
  }
  return {
    days,
    total,
    sources: [...sources]
      .map(([source, counts]) => ({ source, ...counts }))
      .sort((a, b) => b.signups - a.signups || a.source.localeCompare(b.source)),
  };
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
