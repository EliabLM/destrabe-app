import { Router } from 'express';
import { requireAuth, AuthedRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { getEnabledFeatures } from '../lib/featureFlags';
import { deleteAccount } from '../services/accountDeletion';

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
      response.operatorProfile = operatorProfile;
    }

    res.json(response);
  } catch (err) {
    next(err);
  }
});
