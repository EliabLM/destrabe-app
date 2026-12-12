import { Router } from 'express';
import { isLegalSlug, loadLegalHtml } from '../lib/legal';

export const legalRouter = Router();

legalRouter.get('/:doc', (req, res, next) => {
  const doc = req.params.doc;
  if (!isLegalSlug(doc)) return next();
  res.type('html').send(loadLegalHtml(doc));
});
