import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../../app/src/lib/api', () => ({ api }));

import { simulatePayment } from '../../app/src/lib/apiPayments';
import { listOperatorServices } from '../../app/src/lib/apiOperatorServices';

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
});

describe('simulatePayment', () => {
  it('envía el resultado al endpoint de simulación', async () => {
    api.post.mockResolvedValue({ data: { id: 'p1', status: 'CONFIRMED' } });
    const res = await simulatePayment('p1', 'approved');
    expect(api.post).toHaveBeenCalledWith('/payments/p1/simulate', {
      result: 'approved',
    });
    expect(res).toEqual({ id: 'p1', status: 'CONFIRMED' });
  });
});

describe('listOperatorServices', () => {
  const item = {
    id: 's1',
    type: 'BREAKDOWN',
    status: 'ACTIVE',
    originLat: 4.6,
    originLng: -74.1,
    originAddress: 'Calle 1',
    destLat: null,
    destLng: null,
    destAddress: null,
    description: null,
    vehicleType: 'CAR',
    vehicleDescription: 'Chevrolet Spark',
    createdAt: '2026-12-06T10:00:00.000Z',
    client: { name: 'Ana', phoneNumber: '+573001112233' },
    payment: { status: 'CONFIRMED', amount: 50000 },
  };

  it('pide todos los estados en una consulta y valida la respuesta', async () => {
    api.get.mockResolvedValue({ data: { items: [item], nextCursor: null } });
    expect(await listOperatorServices()).toEqual([item]);
    expect(api.get).toHaveBeenCalledWith('/api/operator/services', {
      params: { limit: 100 },
    });
  });

  it('rechaza una respuesta con forma inesperada', async () => {
    api.get.mockResolvedValue({ data: { items: [{ id: 1 }] } });
    await expect(listOperatorServices()).rejects.toThrow();
  });
});
