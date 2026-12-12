import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { errorHandler } from '../src/middleware/errorHandler';
import { ConflictError } from '../src/services/serviceMachine';
import {
  AlreadyProcessedError,
  PaymentPendingError,
} from '../src/services/paymentGateway';
import { ActiveServiceError } from '../src/services/accountDeletion';
import {
  AlreadyAcceptedError,
  QuoteChangedError,
  ServiceExpiredError,
} from '../src/routes/quotes.routes';

function respondTo(err: unknown) {
  const app = express();
  app.get('/boom', () => {
    throw err;
  });
  app.use(errorHandler);
  return request(app).get('/boom');
}

describe('ConflictError como base de los conflictos (#167)', () => {
  it('recibe el código', () => {
    const err = new ConflictError('Ya existe', 'PROFILE_ALREADY_EXISTS');
    expect(err.code).toBe('PROFILE_ALREADY_EXISTS');
    expect(err.status).toBe(409);
  });

  it.each([
    [new AlreadyAcceptedError(), 'ALREADY_ACCEPTED'],
    [new ServiceExpiredError(), 'SERVICE_EXPIRED'],
    [new QuoteChangedError(1000), 'QUOTE_CHANGED'],
    [new AlreadyProcessedError(), 'ALREADY_PROCESSED'],
    [new PaymentPendingError(), 'PAYMENT_PENDING'],
    [new ActiveServiceError(), 'ACTIVE_SERVICE'],
  ])('%o la extiende con su código', (err, code) => {
    expect(err).toBeInstanceOf(ConflictError);
    expect(err).toMatchObject({ status: 409, code });
  });

  it('errorHandler responde QUOTE_CHANGED con amount', async () => {
    const res = await respondTo(new QuoteChangedError(75000));

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'Quote amount changed',
      code: 'QUOTE_CHANGED',
      amount: 75000,
    });
  });
});
