import { Role } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { getTrialBilling, errorCode, TrialBillingRaw } from '../billing/trial-billing';

const DAY_MS = 86400000;

// Stripe read guard for the in-app summary (the e-mail job is not affected):
// - short in-memory cache per organization + subscription, bounded in size;
// - a failure is cached as null for a few seconds so retries do not hammer Stripe;
// - concurrent requests for the same key share one Stripe call;
// - short deadline, no retries; on timeout the billing fields are null.
// Mutable only so tests can shorten the deadline.
export const trialSummaryConfig = {
  ttlMs: 5 * 60 * 1000,
  failureTtlMs: 15 * 1000,
  maxEntries: 1000,
  timeoutMs: 4000,
};

type CacheEntry = { value: TrialBillingRaw | null; expiresAt: number };
const billingCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<TrialBillingRaw | null>>();

export function clearTrialSummaryCache(): void {
  billingCache.clear();
  inFlight.clear();
}

function remember(key: string, value: TrialBillingRaw | null, ttlMs: number): void {
  const now = Date.now();
  billingCache.delete(key);
  if (billingCache.size >= trialSummaryConfig.maxEntries) {
    for (const [k, entry] of billingCache) if (entry.expiresAt <= now) billingCache.delete(k);
    // Still full: drop the oldest entries (Map keeps insertion order).
    for (const k of billingCache.keys()) {
      if (billingCache.size < trialSummaryConfig.maxEntries) break;
      billingCache.delete(k);
    }
  }
  billingCache.set(key, { value, expiresAt: now + ttlMs });
}

function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('Stripe read timed out'), { code: 'TIMEOUT' })), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

async function cachedTrialBilling(organizationId: string, subscriptionId: string | null): Promise<TrialBillingRaw | null> {
  if (!subscriptionId) return null;
  const key = `${organizationId}:${subscriptionId}`;
  const hit = billingCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value;
  const pending = inFlight.get(key);
  if (pending) return pending;

  const { timeoutMs } = trialSummaryConfig;
  const read = (async () => {
    try {
      // SDK timeout without retries, plus our own deadline in case the call hangs.
      const value = await withDeadline(getTrialBilling(subscriptionId, { timeout: timeoutMs, maxNetworkRetries: 0 }), timeoutMs);
      remember(key, value, trialSummaryConfig.ttlMs);
      return value;
    } catch (err) {
      // Stripe down or slow: the summary still answers, without the billing fields.
      console.error(`[trial-summary] billing lookup failed | ${errorCode(err)}`);
      remember(key, null, trialSummaryConfig.failureTtlMs);
      return null;
    } finally {
      inFlight.delete(key);
    }
  })();
  inFlight.set(key, read);
  return read;
}

// Same rule as the subscription screens and routes today (POST /billing/portal
// and /billing/checkout use authorize('ADMIN'); the client checks role === 'ADMIN').
// No new permission: only ADMIN sees billing data.
export function canViewSubscriptionBilling(role: Role): boolean {
  return role === 'ADMIN';
}

export type TrialSummary = {
  subscriptionStatus: string | null;
  // False for roles without access to the subscription: billing fields are
  // null and Stripe is not called.
  canViewBilling: boolean;
  // Billing fields come from Stripe (same source as the D5 e-mail). All null
  // when the account is not in trial, has no subscription, Stripe fails, or
  // the role cannot see the subscription.
  trialEndsAt: string | null;
  firstChargeAt: string | null;
  daysLeft: number | null;
  monthlyPrice: { amountCents: number; currency: string } | null;
  counts: { works: number; quotes: number; cashEntries: number; users: number };
};

// Read-only summary for the logged-in organization: numbers only, no names,
// e-mails or amounts of the account's own records.
export async function getTrialSummary(
  organizationId: string,
  { role, now = new Date() }: { role: Role; now?: Date },
): Promise<TrialSummary | null> {
  const canViewBilling = canViewSubscriptionBilling(role);
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { subscriptionStatus: true, stripeSubscriptionId: true },
  });
  if (!org) return null;

  const [works, quotes, cashEntries, users] = await Promise.all([
    prisma.work.count({ where: { organizationId } }),
    prisma.quote.count({ where: { organizationId, isActive: true } }),
    prisma.cashTransaction.count({ where: { organizationId } }),
    prisma.user.count({ where: { organizationId, isActive: true } }),
  ]);

  const billing = canViewBilling && org.subscriptionStatus === 'trialing'
    ? await cachedTrialBilling(organizationId, org.stripeSubscriptionId)
    : null;

  return {
    subscriptionStatus: org.subscriptionStatus,
    canViewBilling,
    trialEndsAt: billing ? billing.trialEnd.toISOString() : null,
    // With a 7-day trial and card collected at checkout, the first charge is at trial end.
    firstChargeAt: billing ? billing.trialEnd.toISOString() : null,
    daysLeft: billing ? Math.max(0, Math.ceil((billing.trialEnd.getTime() - now.getTime()) / DAY_MS)) : null,
    monthlyPrice: billing ? { amountCents: billing.amountCents, currency: billing.currency } : null,
    counts: { works, quotes, cashEntries, users },
  };
}
