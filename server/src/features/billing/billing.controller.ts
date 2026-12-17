import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { stripe } from '../../lib/stripe';
import { env } from '../../config/env';
import { hashPassword } from '../auth/auth.service';
import { AuthenticatedRequest } from '../auth/auth.types';

// Same plan and trial for a new signup and for finishing an abandoned one.
function checkoutParams(customerId: string, cancelUrl: string) {
  return {
    mode: 'subscription' as const,
    customer: customerId,
    line_items: [{ price: env.STRIPE_PRICE_ID, quantity: 1 }],
    subscription_data: { trial_period_days: 7 },
    success_url: `${env.FRONTEND_URL}/login?registered=true`,
    cancel_url: cancelUrl,
  };
}

function attributionTag() {
  return z.string().trim().toLowerCase().min(1).max(100).optional().catch(undefined);
}

const signupSchema = z.object({
  companyName: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
  // Campaign tags from the landing URL. A bad value must never block a signup.
  utmSource: attributionTag(),
  utmMedium: attributionTag(),
  utmCampaign: attributionTag(),
});

export async function signup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' });
      return;
    }

    const { companyName, email, password, utmSource, utmMedium, utmCampaign } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(400).json({ error: 'Email already in use', code: 'EMAIL_TAKEN' });
      return;
    }

    // Create org + user first
    const passwordHash = await hashPassword(password);
    const org = await prisma.organization.create({
      data: { name: companyName, signupSource: utmSource, signupMedium: utmMedium, signupCampaign: utmCampaign },
    });
    let user;
    try {
      user = await prisma.user.create({
        data: { email, passwordHash, role: 'ADMIN', organizationId: org.id, isActive: true },
      });
    } catch (err) {
      await prisma.organization.delete({ where: { id: org.id } });
      throw err;
    }

    // Create Stripe Customer
    let customer: Awaited<ReturnType<typeof stripe.customers.create>>;
    try {
      customer = await stripe.customers.create({
        email,
        metadata: { organizationId: org.id },
      });
    } catch (err) {
      await prisma.user.delete({ where: { id: user.id } });
      await prisma.organization.delete({ where: { id: org.id } });
      throw err;
    }

    await prisma.organization.update({
      where: { id: org.id },
      data: { stripeCustomerId: customer.id },
    });

    // Create Stripe Checkout Session
    let session: Awaited<ReturnType<typeof stripe.checkout.sessions.create>>;
    try {
      session = await stripe.checkout.sessions.create(checkoutParams(customer.id, `${env.FRONTEND_URL}/signup?canceled=true`));
    } catch (err) {
      await prisma.user.delete({ where: { id: user.id } });
      await prisma.organization.delete({ where: { id: org.id } });
      await stripe.customers.del(customer.id);
      throw err;
    }

    if (!session.url) {
      // Clean up if Stripe didn't return a URL (shouldn't happen in hosted mode)
      await prisma.user.delete({ where: { id: user.id } });
      await prisma.organization.delete({ where: { id: org.id } });
      await stripe.customers.del(customer.id);
      res.status(500).json({ error: 'Failed to create checkout session', code: 'CHECKOUT_ERROR' });
      return;
    }

    res.status(201).json({ checkoutUrl: session.url });
  } catch (err) {
    next(err);
  }
}

// A customer can hold several subscriptions: an abandoned retry checkout leaves a
// newer `incomplete` one next to the paying one. The newest subscription alone
// would lock out a paying customer, so a live one wins over a newer dead one.
const SUBSCRIPTION_PRIORITY: Record<string, number> = { active: 2, trialing: 2, past_due: 1 };
export function pickCurrentSubscription<T extends { status: string; created: number }>(subscriptions: T[]): T | undefined {
  return [...subscriptions].sort((a, b) =>
    (SUBSCRIPTION_PRIORITY[b.status] ?? 0) - (SUBSCRIPTION_PRIORITY[a.status] ?? 0) || b.created - a.created,
  )[0];
}

// Only a checkout that never became a real subscription can be restarted: its
// first payment never went through and it never had a trial. Any other
// subscription (live, canceled, expired after a trial...) already used the
// free trial, so the customer must go through the billing portal instead.
export function isAbandonedSubscription(subscription: { status: string; trial_start?: number | null }): boolean {
  return (subscription.status === 'incomplete' || subscription.status === 'incomplete_expired') && !subscription.trial_start;
}

// Safety cap on how much Stripe history one checkout retry reads (10 pages = 1000 subscriptions).
export const MAX_SUBSCRIPTION_PAGES = 10;

/**
 * Every real (not abandoned) subscription of a customer, across all pages: a used
 * trial can sit behind many newer abandoned checkouts. Returns null when the
 * history is longer than the safety cap or Stripe answers inconsistently; callers
 * must treat null as "already subscribed".
 */
export async function listRealSubscriptions(customerId: string) {
  const real: Awaited<ReturnType<typeof stripe.subscriptions.list>>['data'] = [];
  let startingAfter: string | undefined;
  for (let page = 0; page < MAX_SUBSCRIPTION_PAGES; page++) {
    const result = await stripe.subscriptions.list({
      customer: customerId, status: 'all', limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    real.push(...result.data.filter((s) => !isAbandonedSubscription(s)));
    if (!result.has_more) return real;
    if (result.data.length === 0) return null;
    startingAfter = result.data[result.data.length - 1].id;
  }
  return null;
}

export async function handleWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
  const sig = req.headers['stripe-signature'] as string | undefined;
  if (!sig) {
    res.status(400).json({ error: 'Missing stripe-signature header' });
    return;
  }

  let event: ReturnType<typeof stripe.webhooks.constructEvent>;
  try {
    event = stripe.webhooks.constructEvent(req.body as Buffer, sig, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    res.status(400).json({ error: 'Webhook signature verification failed' });
    return;
  }

  try {
    const relevant = event.type === 'checkout.session.completed' || event.type.startsWith('customer.subscription.') || event.type === 'invoice.paid' || event.type === 'invoice.payment_failed';
    if (relevant) {
      const object = event.data.object as { customer?: string | { id: string } | null };
      const customerId = typeof object.customer === 'string' ? object.customer : object.customer?.id;
      if (customerId) await prisma.$transaction(async tx => {
        // Serialize reconciliation before contacting Stripe so concurrent deliveries cannot
        // commit stale snapshots in reverse order. Stripe remains the source of truth.
        const organizations = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Organization" WHERE "stripeCustomerId" = ${customerId} FOR UPDATE`;
        if (!organizations.length) return;
        const current = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100 }, { timeout: 8000, maxNetworkRetries: 0 });
        const subscription = pickCurrentSubscription(current.data);
        if (!subscription) throw new Error('Subscription reconciliation returned no subscription');
        await tx.organization.update({ where: { id: organizations[0].id }, data: { stripeSubscriptionId: subscription.id, subscriptionStatus: subscription.status } });
      }, { maxWait: 10000, timeout: 15000 });
    }
    res.json({ received: true });
  } catch (err) {
    next(err);
  }
}

export async function billingPortal(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    if (!organizationId) {
      res.status(400).json({ error: 'No organization', code: 'NO_ORGANIZATION' });
      return;
    }

    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { stripeCustomerId: true },
    });

    if (!org?.stripeCustomerId) {
      res.status(400).json({ error: 'No billing account found', code: 'NO_BILLING_ACCOUNT' });
      return;
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: org.stripeCustomerId,
      return_url: `${env.FRONTEND_URL}/settings`,
    });

    res.json({ portalUrl: session.url });
  } catch (err) {
    next(err);
  }
}

/**
 * Finish an abandoned signup. Signup creates the account before Stripe Checkout,
 * so closing the checkout left an account that could log in but had no
 * subscription, could not sign up again (EMAIL_TAKEN) and had nothing to manage
 * in the billing portal. An ADMIN of an organization that never subscribed gets
 * a new checkout with the same plan and trial. Organizations that already had a
 * subscription keep using the billing portal (409 SUBSCRIPTION_EXISTS).
 */
export async function resumeCheckout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user;
    if (!organizationId) {
      res.status(400).json({ error: 'No organization', code: 'NO_ORGANIZATION' });
      return;
    }
    const exists = { status: 409, body: { error: 'Subscription already exists', code: 'SUBSCRIPTION_EXISTS' } };

    const result = await prisma.$transaction(async (tx) => {
      // One retry at a time per organization: concurrent clicks cannot leave two
      // open checkouts that could both become paid subscriptions.
      const rows = await tx.$queryRaw<Array<{ stripeCustomerId: string | null; stripeSubscriptionId: string | null; subscriptionStatus: string | null }>>`SELECT "stripeCustomerId", "stripeSubscriptionId", "subscriptionStatus" FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`;
      const org = rows[0];
      if (!org) return { status: 404, body: { error: 'Organization not found', code: 'NOT_FOUND' } };
      if (org.stripeSubscriptionId || org.subscriptionStatus) return exists;

      let customerId = org.stripeCustomerId;
      if (!customerId) {
        const user = await tx.user.findUnique({ where: { id: userId }, select: { email: true } });
        const customer = await stripe.customers.create({ email: user?.email, metadata: { organizationId } });
        customerId = customer.id;
        await tx.organization.update({ where: { id: organizationId }, data: { stripeCustomerId: customerId } });
      } else {
        // The webhook may be late: any earlier real subscription (paid a moment ago,
        // or a trial already canceled) counts. Saving it on the organization also
        // records that the trial was used, so the next attempt stops above.
        const realSubscriptions = await listRealSubscriptions(customerId);
        // History too long to read in full: fail closed, never hand out a trial.
        if (!realSubscriptions) return exists;
        const existing = pickCurrentSubscription(realSubscriptions);
        if (existing) {
          await tx.organization.update({ where: { id: organizationId }, data: { stripeSubscriptionId: existing.id, subscriptionStatus: existing.status } });
          return exists;
        }
        const open = await stripe.checkout.sessions.list({ customer: customerId, status: 'open', limit: 100 });
        for (const session of open.data) await stripe.checkout.sessions.expire(session.id);
        // More open checkouts than one page: refuse instead of leaving some that could still be paid.
        if (open.has_more) throw new Error('Too many open checkout sessions for customer');
      }

      const session = await stripe.checkout.sessions.create(checkoutParams(customerId, `${env.FRONTEND_URL}/subscription-required`));
      if (!session.url) return { status: 500, body: { error: 'Failed to create checkout session', code: 'CHECKOUT_ERROR' } };
      return { status: 201, body: { checkoutUrl: session.url } };
    }, { maxWait: 10000, timeout: 20000 });

    res.status(result.status).json(result.body);
  } catch (err) {
    next(err);
  }
}
