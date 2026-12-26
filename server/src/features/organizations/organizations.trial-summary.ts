import { prisma } from '../../lib/prisma';
import { getTrialBilling, errorCode } from '../billing/trial-billing';

const DAY_MS = 86400000;

export type TrialSummary = {
  subscriptionStatus: string | null;
  // Billing fields come from Stripe (same source as the D5 e-mail). All null
  // when the account is not in trial, has no subscription, or Stripe fails.
  trialEndsAt: string | null;
  firstChargeAt: string | null;
  daysLeft: number | null;
  monthlyPrice: { amountCents: number; currency: string } | null;
  counts: { works: number; quotes: number; cashEntries: number; users: number };
};

// Read-only summary for the logged-in organization: numbers only, no names,
// e-mails or amounts of the account's own records.
export async function getTrialSummary(organizationId: string, now = new Date()): Promise<TrialSummary | null> {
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

  let billing = null;
  if (org.subscriptionStatus === 'trialing') {
    try {
      billing = await getTrialBilling(org.stripeSubscriptionId);
    } catch (err) {
      // Stripe down: the summary still answers, without the billing fields.
      console.error(`[trial-summary] billing lookup failed | ${errorCode(err)}`);
    }
  }

  return {
    subscriptionStatus: org.subscriptionStatus,
    trialEndsAt: billing ? billing.trialEnd.toISOString() : null,
    // With a 7-day trial and card collected at checkout, the first charge is at trial end.
    firstChargeAt: billing ? billing.trialEnd.toISOString() : null,
    daysLeft: billing ? Math.max(0, Math.ceil((billing.trialEnd.getTime() - now.getTime()) / DAY_MS)) : null,
    monthlyPrice: billing ? { amountCents: billing.amountCents, currency: billing.currency } : null,
    counts: { works, quotes, cashEntries, users },
  };
}
