import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { stripe } from '../../lib/stripe';
import { env } from '../../config/env';
import { hashPassword } from '../auth/auth.service';
import { AuthenticatedRequest } from '../auth/auth.types';

const signupSchema = z.object({
  companyName: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
});

export async function signup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' });
      return;
    }

    const { companyName, email, password } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(400).json({ error: 'Email already in use', code: 'EMAIL_TAKEN' });
      return;
    }

    // Create org + user first
    const passwordHash = await hashPassword(password);
    const org = await prisma.organization.create({ data: { name: companyName } });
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
      session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer: customer.id,
        line_items: [{ price: env.STRIPE_PRICE_ID, quantity: 1 }],
        subscription_data: { trial_period_days: 7 },
        success_url: `${env.FRONTEND_URL}/login?registered=true`,
        cancel_url: `${env.FRONTEND_URL}/signup?canceled=true`,
      });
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
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as {
        customer: string | { id: string } | null;
        subscription: string | { id: string } | null;
      };
      const customerId = typeof session.customer === 'string'
        ? session.customer
        : session.customer?.id ?? null;
      const subscriptionId = typeof session.subscription === 'string'
        ? session.subscription
        : session.subscription?.id ?? null;
      if (customerId && subscriptionId) {
        await prisma.organization.updateMany({
          where: { stripeCustomerId: customerId },
          data: { stripeSubscriptionId: subscriptionId, subscriptionStatus: 'trialing' },
        });
      }
    } else if (event.type === 'customer.subscription.updated') {
      const sub = event.data.object as {
        customer: string | { id: string };
        status: string;
      };
      const customerId = typeof sub.customer === 'string'
        ? sub.customer
        : sub.customer.id;
      await prisma.organization.updateMany({
        where: { stripeCustomerId: customerId },
        data: { subscriptionStatus: sub.status },
      });
    } else if (event.type === 'customer.subscription.deleted') {
      const sub = event.data.object as {
        customer: string | { id: string };
      };
      const customerId = typeof sub.customer === 'string'
        ? sub.customer
        : sub.customer.id;
      await prisma.organization.updateMany({
        where: { stripeCustomerId: customerId },
        data: { subscriptionStatus: 'canceled' },
      });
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
