import { Router } from 'express';
import { requireAuth, AuthedRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { getEnabledFeatures } from '../lib/featureFlags';
import { deleteAccount } from '../services/accountDeletion';

/**
 * /me route — cambio-008 / D3 / REQ-AUTH-011.
 *
 * Endpoint de hidratación de sesión compuesta. La app móvil lo llama
 * tras verify OTP o al reabrir la app para restaurar el estado del usuario.
 *
 * GET /api/me — requireAuth. Retorna el usuario con sus perfiles asociados
 * (clientProfile, operatorProfile). Sin sesión → 401.
 */

export const meRouter = Router();

meRouter.use(requireAuth);

/**
 * GET /api/me/features — flags activos para la sesión (issue #13). La app los
 * carga al iniciar sesión para mostrar u ocultar UI.
 */
meRouter.get('/features', async (req, res, next) => {
  try {
    const features = await getEnabledFeatures((req as AuthedRequest).user);
    res.json({ features });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/me — borra (anonimiza) la cuenta de la sesión (DCC-14).
 * 204; 409 ACTIVE_SERVICE si tiene un servicio activo.
 */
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

    // REQ-AUTH-011: Separate user fields from profiles. Profiles go at top
    // level so the mobile app can access them directly.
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
