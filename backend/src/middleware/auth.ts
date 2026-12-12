import type { Request, RequestHandler } from 'express';
import { UserRole } from '@destrabe/shared';
import { auth } from '../lib/auth';

export interface AuthedRequest extends Request {
  user?: {
    id: string;
    phone: string;
    role: UserRole;
    sessionId?: string;
  };
}

interface BetterAuthUser {
  id: string;
  phoneNumber?: string | null;
  role: string;
}

interface BetterAuthSession {
  user: BetterAuthUser;
  session?: { id: string };
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  try {
    const session = await auth.api.getSession({ headers: req.headers });
    if (!session) {
      return res
        .status(401)
        .json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
    }
    const s = session as BetterAuthSession;
    (req as AuthedRequest).user = {
      id: s.user.id,
      phone: s.user.phoneNumber ?? '',
      role: s.user.role as UserRole,
      sessionId: s.session?.id,
    };
    next();
  } catch (err) {
    if ((err as { statusCode?: number }).statusCode === 401) {
      return res
        .status(401)
        .json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
    }
    next(err);
  }
};

export function requireRole(role: UserRole): RequestHandler {
  return (req, res, next) => {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== role) {
      return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' });
    }
    next();
  };
}
