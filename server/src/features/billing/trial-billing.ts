import { stripe } from '../../lib/stripe';

export type TrialBillingRaw = { trialEnd: Date; amountCents: number; currency: string };

// First charge date (trial end) and monthly price, read from the live
// subscription in Stripe, never guessed. Used by the D5 e-mail and the
// in-app trial summary. Anything missing or unexpected returns null.
// Stripe errors are thrown: each caller decides what to do. Without options
// the SDK defaults apply (the e-mail job); the in-app summary passes a short
// timeout and no retries.
export async function getTrialBilling(
  subscriptionId: string | null | undefined,
  options?: { timeout?: number; maxNetworkRetries?: number },
): Promise<TrialBillingRaw | null> {
  if (!subscriptionId) return null;
  const sub = options
    ? await stripe.subscriptions.retrieve(subscriptionId, {}, options)
    : await stripe.subscriptions.retrieve(subscriptionId);
  const price = sub.items?.data?.[0]?.price;
  if (sub.status !== 'trialing' || !sub.trial_end || !price?.unit_amount || !price.currency || price.recurring?.interval !== 'month') return null;
  return { trialEnd: new Date(sub.trial_end * 1000), amountCents: price.unit_amount, currency: price.currency.toUpperCase() };
}

// Error messages from Stripe/SMTP can echo personal data: log only a code.
export function errorCode(err: unknown): string {
  const e = err as { code?: unknown; responseCode?: unknown; name?: unknown };
  return String(e?.code ?? e?.responseCode ?? e?.name ?? 'unknown').slice(0, 40);
}
