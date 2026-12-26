import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { authorize } from '../../middlewares/authorize';
import rateLimit from 'express-rate-limit';
import { createDatabaseRateLimitStore } from '../../lib/database-rate-limit-store';
import { AuthenticatedRequest } from '../auth/auth.types';
import {
  handleListOrgs,
  handleSignupFunnel,
  handleActivation,
  handleCreateOrg,
  handleUpdateOrg,
  handleCreateAdmin,
  handleGetCurrentOrg,
  handleGetTrialSummary,
  handleUpdateOrgSettings,
  handleUploadLogo,
  upload,
} from './organizations.controller';

export const organizationsRouter = Router();

// Per user (runs after authenticate): the card loads once per screen, so this
// is generous for real use and stops a client from looping on the endpoint.
const TRIAL_SUMMARY_WINDOW_MS = 5 * 60 * 1000;
export const TRIAL_SUMMARY_LIMIT = 30;
const trialSummaryLimit = rateLimit({
  windowMs: TRIAL_SUMMARY_WINDOW_MS,
  limit: TRIAL_SUMMARY_LIMIT,
  store: createDatabaseRateLimitStore({ bucket: 'trial-summary', windowMs: TRIAL_SUMMARY_WINDOW_MS }),
  keyGenerator: (req) => `user:${(req as AuthenticatedRequest).user.userId}`,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: 'Too many requests', code: 'RATE_LIMITED' }),
});

// Routes accessible without SUPER_ADMIN (must come before the use() call below)
organizationsRouter.get('/current', authenticate, handleGetCurrentOrg);
organizationsRouter.get('/current/trial-summary', authenticate, trialSummaryLimit, handleGetTrialSummary);
organizationsRouter.patch('/current/settings', authenticate, authorize('ADMIN'), handleUpdateOrgSettings);
organizationsRouter.post(
  '/:id/logo',
  authenticate,
  authorize('ADMIN', 'SUPER_ADMIN'),
  upload.single('logo'),
  handleUploadLogo,
);

// SUPER_ADMIN-only routes
organizationsRouter.use(authenticate, authorize('SUPER_ADMIN'));
organizationsRouter.get('/', handleListOrgs);
organizationsRouter.get('/funnel', handleSignupFunnel);
organizationsRouter.get('/activation', handleActivation);
organizationsRouter.post('/', handleCreateOrg);
organizationsRouter.patch('/:id', handleUpdateOrg);
organizationsRouter.post('/:orgId/admin', handleCreateAdmin);
