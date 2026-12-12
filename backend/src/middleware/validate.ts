import type { Request, RequestHandler } from 'express';
import type { ZodSchema } from 'zod';
import { ZodError } from 'zod';

export interface ValidatedRequest extends Request {
  validated?: Record<string, unknown>;
}

export function validate<T extends ZodSchema>(
  schema: T,
  source: 'body' | 'query' | 'params',
): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const error = result.error as ZodError;
      return res.status(400).json({
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        issues: error.issues,
      });
    }

    const vReq = req as ValidatedRequest;
    if (!vReq.validated) vReq.validated = {};
    vReq.validated[source] = result.data;

    next();
  };
}
