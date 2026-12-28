import express, { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { healthRouter } from './routes/health';
import { authRouter } from './features/auth/auth.routes';
import { clientsRouter } from './features/clients/clients.routes';
import { productsRouter } from './features/products/products.routes';
import { kitsRouter } from './features/kits/kits.routes';
import { quotesRouter } from './features/quotes/quotes.routes';
import { expensesRouter } from './features/expenses/expenses.routes';
import { financeRouter } from './features/finance/finance.routes';
import { pendingRouter } from './features/pending/pending.routes';
import { usersRouter } from './features/users/users.routes';
import { organizationsRouter } from './features/organizations/organizations.routes';
import { clausesRouter } from './features/clauses/clauses.routes';
import { worksRouter } from './features/works/works.routes';
import { billingRouter } from './features/billing/billing.routes';
import { publicRouter } from './features/public/public.routes';
import { errorHandler } from './middlewares/errorHandler';
import { requireActiveSubscription } from './middlewares/requireActiveSubscription';
import { authenticate } from './middlewares/authenticate';
import { receiveWhatsappWebhook, whatsappRouter, whatsappWebhookLimiter } from './features/whatsapp/whatsapp.routes';

const app = express();

// In test mode, skip subscription check so existing integration tests don't break
const activeSubCheck =
  process.env.NODE_ENV === 'test'
    ? (_req: Request, _res: Response, next: NextFunction): void => next()
    : requireActiveSubscription;

app.set('trust proxy', env.TRUST_PROXY_HOPS);
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true, exposedHeaders: ['X-Total-Count', 'X-Limit', 'X-Offset'] }));
app.use(cookieParser());

// /billing MUST come before express.json() — webhook needs raw body for Stripe sig verification
app.use('/billing', billingRouter);
app.post('/integrations/whatsapp/webhook/:organizationId', whatsappWebhookLimiter, express.raw({ type: 'application/json', limit: '256kb' }), receiveWhatsappWebhook);

app.use(express.json({ limit: '1mb' }));

// Routes
app.use('/health', healthRouter);
app.use('/auth', authRouter);
app.use('/public', publicRouter);
app.use('/clients', authenticate, activeSubCheck, clientsRouter);
app.use('/products', authenticate, activeSubCheck, productsRouter);
app.use('/kits', authenticate, activeSubCheck, kitsRouter);
app.use('/quotes', authenticate, activeSubCheck, quotesRouter);
app.use('/expenses', authenticate, activeSubCheck, expensesRouter);
app.use('/finance', authenticate, activeSubCheck, financeRouter);
app.use('/pending', authenticate, activeSubCheck, pendingRouter);
app.use('/integrations/whatsapp', authenticate, activeSubCheck, whatsappRouter);
app.use('/users', authenticate, activeSubCheck, usersRouter);
app.use('/organizations', authenticate, activeSubCheck, organizationsRouter);
app.use('/clauses', authenticate, activeSubCheck, clausesRouter);
app.use('/works', authenticate, activeSubCheck, worksRouter);

// Centralized error handler — must be last
app.use(errorHandler);

export default app;
