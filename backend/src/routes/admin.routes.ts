import { Router, type RequestHandler } from 'express';
import {
  closeRefundCaseSchema,
  listAdminRefundCasesQuerySchema,
  UserRole,
  type CloseRefundCaseInput,
  type ListAdminRefundCasesQuery,
} from '@destrabe/shared';
import { decodeListCursor } from '../lib/listCursor';
import { requireAuth, type AuthedRequest } from '../middleware/auth';
import { validate, type ValidatedRequest } from '../middleware/validate';
import {
  closeRefundCase,
  listAdminRefundCases,
} from '../services/adminRefundCases';

export const adminRefundCasesRouter = Router();

const notFound = { error: 'Not Found', code: 'NOT_FOUND' };

const adminOrNotFound: RequestHandler = (req, res, next) => {
  if ((req as AuthedRequest).user?.role !== UserRole.ADMIN) {
    return res.status(404).json(notFound);
  }
  next();
};

adminRefundCasesRouter.use(requireAuth, adminOrNotFound);

adminRefundCasesRouter.get(
  '/',
  validate(listAdminRefundCasesQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const { status, limit, cursor } = (req as ValidatedRequest).validated![
        'query'
      ] as ListAdminRefundCasesQuery;
      const after = cursor ? decodeListCursor(cursor) : null;
      if (cursor && !after) {
        return res
          .status(400)
          .json({ error: 'Validation failed', code: 'VALIDATION_ERROR' });
      }
      res.json(await listAdminRefundCases(status, { limit, after }));
    } catch (err) {
      next(err);
    }
  },
);

adminRefundCasesRouter.post(
  '/:id/close',
  validate(closeRefundCaseSchema, 'body'),
  async (req, res, next) => {
    try {
      const { note } = (req as ValidatedRequest).validated![
        'body'
      ] as CloseRefundCaseInput;
      const closed = await closeRefundCase(
        req.params.id as string,
        (req as AuthedRequest).user!.id,
        note,
      );
      if (!closed) return res.status(404).json(notFound);
      res.json(closed);
    } catch (err) {
      next(err);
    }
  },
);
