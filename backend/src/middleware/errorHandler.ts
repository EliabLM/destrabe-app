import type { ErrorRequestHandler } from 'express';
import { ConflictError } from '../lib/errors';
import { logger } from '../lib/logger';

function statusOf(err: { status?: unknown; statusCode?: unknown }): number {
  const status = err.status ?? err.statusCode;
  return typeof status === 'number' && status >= 400 && status <= 599
    ? status
    : 500;
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const status = statusOf(err ?? {});
  if (status < 500) {
    res.status(status).json({
      error: err.message,
      code: err.code ?? 'INTERNAL_ERROR',
      ...(err instanceof ConflictError ? err.details : {}),
    });
    return;
  }
  const requestId = req.id === undefined ? undefined : String(req.id);
  if (req.log) {
    res.err = err;
  } else {
    logger.error({ err, status }, 'request failed');
  }
  const domainCode =
    typeof err?.status === 'number' && typeof err.code === 'string'
      ? err.code
      : undefined;
  res.status(status).json({
    error: 'Internal Server Error',
    code: domainCode ?? 'INTERNAL_ERROR',
    ...(requestId ? { requestId } : {}),
  });
};
