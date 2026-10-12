import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

export const healthRouter = Router();

// Probes the database so uptime checks see an outage instead of a healthy-looking process.
healthRouter.get('/', async (_req: Request, res: Response) => {
  const timestamp = new Date().toISOString();
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', database: 'ok', timestamp });
  } catch {
    res.status(503).json({ status: 'error', database: 'unreachable', timestamp });
  }
});
