import crypto from 'crypto';
import { Prisma, TrialEmailKind } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { env } from '../../config/env';
import { sendEmail, OutgoingEmail } from '../../lib/email';
import { stripe } from '../../lib/stripe';
import { isExcludedName } from '../organizations/organizations.activation';
import { TRIAL_EMAIL_TEXTS, TRIAL_EMAIL_FOOTER, TRIAL_EMAIL_UNSUBSCRIBE_LABEL } from './trial-emails.texts';

// Up to 3 e-mails per self-signup organization during the 7-day trial.
// Off unless TRIAL_EMAILS_ENABLED=true. Each kind goes once: a TrialEmail row
// (unique per organization and kind) is written BEFORE sending, so two runs at
// the same time send one e-mail, and a failed send is not retried. The write is
// conditional on the account's current state and checked again before sending.

const DAY_MS = 86400000;
export const TRIAL_EMAIL_BATCH = 50;

type Rule = {
  kind: TrialEmailKind;
  // Age of the organization (days since signup): [minDays, maxDays).
  // The upper bound keeps an old base from getting a burst when the flag is turned on.
  minDays: number;
  maxDays: number;
  statuses: string[];
  onlyWithoutWorks?: boolean;
  path: string;
};

export const TRIAL_EMAIL_RULES: Rule[] = [
  { kind: 'D1', minDays: 1, maxDays: 4, statuses: ['trialing'], onlyWithoutWorks: true, path: '/works' },
  { kind: 'D5', minDays: 5, maxDays: 7, statuses: ['trialing'], path: '/settings' },
  // Trial over and not paying. "incomplete*" without a trial is an abandoned checkout, not a trial.
  { kind: 'D7', minDays: 7, maxDays: 14, statuses: ['past_due', 'canceled', 'unpaid', 'paused'], path: '/subscription-required' },
];

export function trialEmailsEnabled(): boolean {
  return process.env.TRIAL_EMAILS_ENABLED === 'true';
}

function unsubscribeSignature(organizationId: string): string {
  return crypto.createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(`trial-emails-unsubscribe:${organizationId}`)
    .digest('base64url');
}

export function unsubscribeUrl(organizationId: string): string {
  const params = new URLSearchParams({ o: organizationId, t: unsubscribeSignature(organizationId) });
  return `${env.FRONTEND_URL}/parar-emails?${params}`;
}

export function isValidUnsubscribeToken(organizationId: unknown, token: unknown): organizationId is string {
  if (typeof organizationId !== 'string' || typeof token !== 'string' || !organizationId || organizationId.length > 100) return false;
  const expected = Buffer.from(unsubscribeSignature(organizationId));
  const given = Buffer.from(token);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

export async function unsubscribeOrganization(organizationId: string): Promise<void> {
  await prisma.organization.updateMany({
    where: { id: organizationId, trialEmailsOptOutAt: null },
    data: { trialEmailsOptOutAt: new Date() },
  });
}

export type TrialBilling = { firstCharge: string; amount: string };

// D5 states the first charge date and amount, so both come from the live
// subscription in Stripe (trial end and plan price), never from a guess.
// Anything missing or unexpected returns null and the D5 is not sent.
export async function trialBillingDetails(subscriptionId: string | null): Promise<TrialBilling | null> {
  if (!subscriptionId) return null;
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const price = sub.items?.data?.[0]?.price;
  if (sub.status !== 'trialing' || !sub.trial_end || !price?.unit_amount || !price.currency || price.recurring?.interval !== 'month') return null;
  return {
    firstCharge: new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' })
      .format(new Date(sub.trial_end * 1000)),
    amount: new Intl.NumberFormat('pt-BR', { style: 'currency', currency: price.currency.toUpperCase() })
      .format(price.unit_amount / 100).replace(/\u00a0/g, ' '),
  };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_m, key: string) => values[key] ?? '');
}

export function renderTrialEmail(
  kind: TrialEmailKind,
  { to, organizationId, companyName, works, quotes, billing }: { to: string; organizationId: string; companyName: string; works: number; quotes: number; billing?: TrialBilling | null },
): OutgoingEmail {
  const text = TRIAL_EMAIL_TEXTS[kind];
  const rule = TRIAL_EMAIL_RULES.find((r) => r.kind === kind) as Rule;
  const values = {
    empresa: companyName, obras: String(works), orcamentos: String(quotes),
    data_cobranca: billing?.firstCharge ?? '', valor: billing?.amount ?? '',
  };
  const link = `${env.FRONTEND_URL}${rule.path}`;
  const stop = unsubscribeUrl(organizationId);
  const paragraphs = text.paragraphs.map((p) => fill(p, values));
  const htmlValues = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, escapeHtml(v)]));
  const html = `
    <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#222">
      ${text.paragraphs.map((p) => `<p style="line-height:1.6">${fill(escapeHtml(p), htmlValues)}</p>`).join('\n      ')}
      <p><a href="${escapeHtml(link)}" style="display:inline-block;margin:16px 0;padding:12px 24px;background:#1f2937;color:#fff;border-radius:6px;text-decoration:none;font-weight:600">${escapeHtml(text.button)}</a></p>
      <p style="color:#777;font-size:12px;line-height:1.5">${escapeHtml(TRIAL_EMAIL_FOOTER)}<br>
        <a href="${escapeHtml(stop)}" style="color:#777">${escapeHtml(TRIAL_EMAIL_UNSUBSCRIBE_LABEL)}</a></p>
    </div>`;
  const plain = [...paragraphs, '', `${text.button}: ${link}`, '', TRIAL_EMAIL_FOOTER, `${TRIAL_EMAIL_UNSUBSCRIBE_LABEL}: ${stop}`].join('\n');
  return { to, subject: fill(text.subject, values), html, text: plain, headers: { 'List-Unsubscribe': `<${stop}>` } };
}

// Error messages from SMTP/Stripe can echo the recipient: log only a code.
function errorCode(err: unknown): string {
  const e = err as { code?: unknown; responseCode?: unknown; name?: unknown };
  return String(e?.code ?? e?.responseCode ?? e?.name ?? 'unknown').slice(0, 40);
}

export type TrialEmailRunResult = { enabled: boolean; sent: number; failed: number };

// The account can change between the selection and the send (unsubscribe link,
// cancellation, first work created). Both the claim and a last check right
// before sending read the CURRENT row, so a late change stops the e-mail.
function stillEligibleSql(rule: Rule, organizationId: string): Prisma.Sql {
  return Prisma.sql`o.id = ${organizationId}
    AND o."isActive" = true
    AND o."trialEmailsOptOutAt" IS NULL
    AND o."subscriptionStatus" = ANY(${rule.statuses})
    ${rule.onlyWithoutWorks ? Prisma.sql`AND NOT EXISTS (SELECT 1 FROM "Work" w WHERE w."organizationId" = o.id)` : Prisma.empty}`;
}

// One statement: the row is written only if the account is still eligible now
// and no other run took it (unique organization + kind). 0 rows = skip.
async function claimTrialEmail(rule: Rule, organizationId: string, now: Date): Promise<boolean> {
  const inserted = await prisma.$executeRaw`
    INSERT INTO "TrialEmail" (id, "organizationId", kind, "sentAt", failed)
    SELECT ${crypto.randomUUID()}, o.id, ${rule.kind}::"TrialEmailKind", ${now}, false
    FROM "Organization" o
    WHERE ${stillEligibleSql(rule, organizationId)}
    ON CONFLICT ("organizationId", kind) DO NOTHING`;
  return inserted === 1;
}

async function isStillEligible(rule: Rule, organizationId: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ ok: number }[]>`
    SELECT 1 AS ok FROM "Organization" o WHERE ${stillEligibleSql(rule, organizationId)}`;
  return rows.length === 1;
}

// Test seams only: let a test change the account at an exact point of the run.
export type TrialEmailHooks = {
  afterSelect?: (organizationId: string) => Promise<void>;
  afterClaim?: (organizationId: string) => Promise<void>;
};

export async function sendTrialEmails({
  now = new Date(),
  batch = TRIAL_EMAIL_BATCH,
  send = sendEmail,
  hooks = {},
}: { now?: Date; batch?: number; send?: (email: OutgoingEmail) => Promise<void>; hooks?: TrialEmailHooks } = {}): Promise<TrialEmailRunResult> {
  if (!trialEmailsEnabled()) return { enabled: false, sent: 0, failed: 0 };
  let sent = 0;
  let failed = 0;

  for (const rule of TRIAL_EMAIL_RULES) {
    const candidates = await prisma.organization.findMany({
      where: {
        isActive: true,
        // Only self-signups: the signup flow is what creates the Stripe customer.
        stripeCustomerId: { not: null },
        subscriptionStatus: { in: rule.statuses },
        trialEmailsOptOutAt: null,
        createdAt: { lte: new Date(now.getTime() - rule.minDays * DAY_MS), gt: new Date(now.getTime() - rule.maxDays * DAY_MS) },
        trialEmails: { none: { kind: rule.kind } },
        ...(rule.onlyWithoutWorks ? { works: { none: {} } } : {}),
      },
      select: {
        id: true,
        name: true,
        stripeSubscriptionId: true,
        users: { where: { role: 'ADMIN', isActive: true }, orderBy: { createdAt: 'asc' }, take: 1, select: { email: true } },
      },
      orderBy: { createdAt: 'asc' },
      take: batch,
    });

    for (const org of candidates) {
      const to = org.users[0]?.email;
      if (!to || isExcludedName(org.name)) continue;
      let billing: TrialBilling | null = null;
      if (rule.kind === 'D5') {
        // Read before claiming: if Stripe is down the D5 just waits for the next run.
        try {
          billing = await trialBillingDetails(org.stripeSubscriptionId);
        } catch (err) {
          console.error(`[trial-emails] D5 billing lookup failed | ${errorCode(err)}`);
          continue;
        }
        if (!billing) continue;
      }
      await hooks.afterSelect?.(org.id);
      if (!(await claimTrialEmail(rule, org.id, now))) continue; // changed since selection, or another run took it
      await hooks.afterClaim?.(org.id);
      const [works, quotes] = rule.kind === 'D5'
        ? await Promise.all([
          prisma.work.count({ where: { organizationId: org.id } }),
          prisma.quote.count({ where: { organizationId: org.id, isActive: true } }),
        ])
        : [0, 0];
      // Last check right before sending: a change after the claim releases it and sends nothing.
      if (!(await isStillEligible(rule, org.id))) {
        await prisma.trialEmail.deleteMany({ where: { organizationId: org.id, kind: rule.kind } });
        continue;
      }
      try {
        await send(renderTrialEmail(rule.kind, { to, organizationId: org.id, companyName: org.name, works, quotes, billing }));
        sent++;
      } catch (err) {
        failed++;
        await prisma.trialEmail.updateMany({ where: { organizationId: org.id, kind: rule.kind }, data: { failed: true } });
        // No organization id or address in the log: only the kind and an error code.
        console.error(`[trial-emails] ${rule.kind} send failed | ${errorCode(err)}`);
      }
    }
  }
  if (sent || failed) console.log(`[trial-emails] sent=${sent} failed=${failed}`);
  return { enabled: true, sent, failed };
}

// Hourly while the flag is on; with the flag off nothing is scheduled.
export function startTrialEmailsJob({ intervalMs = 3600000 } = {}): () => void {
  if (!trialEmailsEnabled()) return () => {};
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await sendTrialEmails();
    } catch (err) {
      console.error('[trial-emails] job error:', errorCode(err));
    } finally {
      running = false;
    }
  };
  void run();
  const timer = setInterval(run, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
