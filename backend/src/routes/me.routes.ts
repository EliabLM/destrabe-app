import { Router } from 'express';
import { listRefundCasesQuerySchema } from '@destrabe/shared';
import { requireAuth, AuthedRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import type { ValidatedRequest } from '../middleware/validate';
import { decodeListCursor } from '../lib/listCursor';
import { prisma } from '../lib/prisma';
import { getEnabledFeatures } from '../lib/featureFlags';
import { deleteAccount } from '../services/accountDeletion';
import { listRefundCases } from '../services/refundCases';
import { toOperatorProfileView } from '../services/operatorPhoto';
import { photoStorageOf } from './photos.routes';

export const meRouter = Router();

meRouter.use(requireAuth);

meRouter.get('/features', async (req, res, next) => {
  try {
    const features = await getEnabledFeatures((req as AuthedRequest).user);
    res.json({ features });
  } catch (err) {
    next(err);
  }
});

meRouter.get(
  '/refund-cases',
  validate(listRefundCasesQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const { limit, cursor } = (req as ValidatedRequest).validated![
        'query'
      ] as {
        limit: number;
        cursor?: string;
      };
      const after = cursor ? decodeListCursor(cursor) : null;
      if (cursor && !after) {
        return res
          .status(400)
          .json({ error: 'Validation failed', code: 'VALIDATION_ERROR' });
      }
      const userId = (req as AuthedRequest).user!.id;
      res.json(await listRefundCases(userId, { limit, after }));
    } catch (err) {
      next(err);
    }
  },
);

meRouter.delete('/', async (req, res, next) => {
  try {
    await deleteAccount((req as AuthedRequest).user!.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

meRouter.get('/', async (req, res, next) => {
  try {
    const user = (req as AuthedRequest).user!;

    const result = await prisma.user.findUnique({
      where: { id: user.id },
      include: {
        clientProfile: true,
        operatorProfile: true,
      },
    });

    if (!result) {
      return res
        .status(404)
        .json({ error: 'User not found', code: 'NOT_FOUND' });
    }

    const { clientProfile, operatorProfile, ...userFields } = result;

    const response: Record<string, unknown> = {
      user: userFields,
    };
    if (clientProfile) {
      response.clientProfile = clientProfile;
    }
    if (operatorProfile) {
      response.operatorProfile = toOperatorProfileView(
        operatorProfile,
        photoStorageOf(req) !== null,
      );
    }

    res.json(response);
  } catch (err) {
    next(err);
  }
});
