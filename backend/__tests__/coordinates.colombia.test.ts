import { describe, it, expect, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { createServiceSchema } from '@destrabe/shared';
import { validate } from '../src/middleware/validate';

function run(body: unknown) {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  const next = vi.fn();
  validate(createServiceSchema, 'body')(
    { body } as unknown as Request,
    res as unknown as Response,
    next as unknown as NextFunction,
  );
  return { res, next };
}

describe('POST /services — Colombia (DCC-21)', () => {
  it('Cartagena (10,391, -75,479) → pasa a la ruta', () => {
    const { res, next } = run({
      type: 'BREAKDOWN',
      originLat: 10.391,
      originLng: -75.479,
      destLat: 10.4,
      destLng: -75.5,
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
    });
    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('Santiago de Chile (-33,44, -70,66) → 400 con el mensaje en español', () => {
    const { res, next } = run({
      type: 'BREAKDOWN',
      originLat: -33.44,
      originLng: -70.66,
      destLat: 10.4,
      destLng: -75.5,
    });
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    const body = res.json.mock.calls[0][0];
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.issues[0].message).toBe(
      'Por ahora Destrabe solo funciona en Colombia',
    );
  });
});
