import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../../app/src/lib/api', () => ({ api }));

import { simulatePayment } from '../../app/src/lib/apiPayments';
import { listActiveOperatorServices } from '../../app/src/lib/apiOperatorServices';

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

describe('listActiveOperatorServices', () => {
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
    createdAt: '2026-12-06T10:00:00.000Z',
    client: { name: 'Ana', phoneNumber: '+573001112233' },
    payment: { status: 'CONFIRMED', amount: 50000 },
  };

  it('pide solo los ACTIVE y valida la respuesta', async () => {
    api.get.mockResolvedValue({ data: { items: [item], nextCursor: null } });
    expect(await listActiveOperatorServices()).toEqual([item]);
    expect(api.get).toHaveBeenCalledWith('/api/operator/services', {
      params: { status: 'ACTIVE' },
    });
  });

  it('rechaza una respuesta con forma inesperada', async () => {
    api.get.mockResolvedValue({ data: { items: [{ id: 1 }] } });
    await expect(listActiveOperatorServices()).rejects.toThrow();
  });
});
