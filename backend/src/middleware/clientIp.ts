import type { RequestHandler } from 'express';

export function parseTrustProxy(value: string): false | number | string[] {
  const v = value.trim();
  if (v === 'false') return false;
  if (v === 'true') {
    throw new Error('TRUST_PROXY=true is not allowed; list the proxy networks');
  }
  if (/^\d+$/.test(v)) return Number(v);
  return v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const normalizeClientIp: RequestHandler = (req, _res, next) => {
  if (req.ip) req.headers['x-forwarded-for'] = req.ip;
  else delete req.headers['x-forwarded-for'];
  next();
};
