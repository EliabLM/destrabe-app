import { Router } from 'express';
import { isLegalSlug, loadLegalHtml } from '../lib/legal';

/**
 * Textos legales públicos (DCC-14): sin sesión, para la URL que piden las
 * tiendas de aplicaciones y para abrirlos desde la app.
 */
export const legalRouter = Router();

legalRouter.get('/:doc', (req, res, next) => {
  const doc = req.params.doc;
  if (!isLegalSlug(doc)) return next();
  res.type('html').send(loadLegalHtml(doc));
});
