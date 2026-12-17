import { Router, raw } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { authorize } from '../../middlewares/authorize';
import { handleWebhook, billingPortal, resumeCheckout } from './billing.controller';

export const billingRouter = Router();

// Stripe webhook — must use raw body, NOT json-parsed
billingRouter.post(
  '/webhook',
  raw({ type: 'application/json' }),
  handleWebhook,
);

// Authenticated — create customer portal session
billingRouter.post('/portal', authenticate, authorize('ADMIN'), billingPortal);

// Authenticated — finish a signup whose checkout was abandoned
billingRouter.post('/checkout', authenticate, authorize('ADMIN'), resumeCheckout);
