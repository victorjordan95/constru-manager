import { Role } from '@prisma/client';
import { Request } from 'express';

export interface JwtPayload {
  userId: string;
  role: Role;
  organizationId: string | null;
  subscriptionStatus: string | null;
  /** Present on tokens issued after persistent auth sessions were introduced. */
  sessionId?: string;
}

export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}
