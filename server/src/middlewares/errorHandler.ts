import { Request, Response, NextFunction } from 'express';

export interface AppError extends Error {
  statusCode?: number;
  code?: string;
}

export function errorHandler(
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const statusCode = err.statusCode ?? 500;
  const code = err.code ?? 'INTERNAL_ERROR';

  if (process.env.NODE_ENV !== 'production') {
    console.error(err);
  } else {
    console.error(`[${code}] ${err.message}`);
  }

  // Only expose the original message for explicit operational errors (4xx);
  // unexpected 5xx errors must not leak internal details to clients.
  const isOperational = err.statusCode !== undefined && statusCode < 500;
  res.status(statusCode).json({
    error: isOperational ? err.message : 'An unexpected error occurred',
    code,
  });
}
