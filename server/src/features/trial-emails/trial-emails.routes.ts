import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { createDatabaseRateLimitStore } from '../../lib/database-rate-limit-store';
import { isValidUnsubscribeToken, unsubscribeOrganization } from './trial-emails.service';

export const trialEmailsRouter = Router();

const WINDOW_MS = 15 * 60 * 1000;
const unsubscribeLimit = rateLimit({
  windowMs: WINDOW_MS,
  limit: 20,
  store: createDatabaseRateLimitStore({ bucket: 'trial-email-unsubscribe', windowMs: WINDOW_MS }),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: 'Too many requests', code: 'RATE_LIMITED' }),
});

// POST only: a mail scanner that opens the link (GET on the frontend page)
// does not unsubscribe anyone; the page asks for one click.
trialEmailsRouter.post('/unsubscribe', unsubscribeLimit, async (req, res, next) => {
  try {
    const { o, t } = (req.body ?? {}) as { o?: unknown; t?: unknown };
    if (!isValidUnsubscribeToken(o, t)) {
      res.status(400).json({ error: 'Invalid link', code: 'INVALID_UNSUBSCRIBE_LINK' });
      return;
    }
    await unsubscribeOrganization(o);
    res.json({ unsubscribed: true });
  } catch (err) {
    next(err);
  }
});
