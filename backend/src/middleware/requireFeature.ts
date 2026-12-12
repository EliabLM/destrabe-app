import type { RequestHandler } from 'express';
import type { FeatureFlag } from '@destrabe/shared';
import { isFeatureEnabled } from '../lib/featureFlags';
import type { AuthedRequest } from './auth';

export function requireFeature(flag: FeatureFlag): RequestHandler {
  return async (req, res, next) => {
    try {
      if (await isFeatureEnabled(flag, (req as AuthedRequest).user)) {
        return next();
      }
      res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
    } catch (err) {
      next(err);
    }
  };
}
