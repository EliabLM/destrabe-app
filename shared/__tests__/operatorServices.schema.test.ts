import { describe, expect, it } from 'vitest';
import {
  listOperatorServicesQuerySchema,
  listOperatorServicesResponseSchema,
} from '../src';

describe('GET /api/operator/services contract', () => {
  it('accepts ACTIVE or COMPLETED and the list paging rules', () => {
    expect(listOperatorServicesQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(
      listOperatorServicesQuerySchema.parse({ status: 'ACTIVE', limit: '5' }),
    ).toEqual({ status: 'ACTIVE', limit: 5 });
    expect(
      listOperatorServicesQuerySchema.parse({ status: 'COMPLETED' }).status,
    ).toBe('COMPLETED');
    for (const query of [
      { status: 'PENDING' },
      { status: 'CANCELLED' },
      { limit: '0' },
      { limit: '101' },
      { cursor: '???' },
      { operatorProfileId: 'other' },
    ]) {
      expect(listOperatorServicesQuerySchema.safeParse(query).success).toBe(
        false,
      );
    }
  });

  it('only accepts items with minimal client contact and payment status', () => {
    const item = {
      id: 'svc-1',
      type: 'BREAKDOWN',
      status: 'ACTIVE',
      originLat: 1,
      originLng: 2,
      originAddress: 'Calle 1',
      destLat: null,
      destLng: null,
      destAddress: null,
      description: null,
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      createdAt: '2026-11-14T00:00:00.000Z',
      client: { name: 'Ana', phoneNumber: '+573000000001' },
      payment: { status: 'PENDING', amount: 120000 },
    };
    expect(
      listOperatorServicesResponseSchema.parse({
        items: [item, { ...item, id: 'svc-2', payment: null }],
        nextCursor: null,
      }).items,
    ).toHaveLength(2);
    for (const bad of [
      { ...item, clientProfileId: 'cp-1' },
      { ...item, client: { ...item.client, userId: 'u-1' } },
      { ...item, payment: { ...item.payment, mpPaymentId: 'mp-1' } },
    ]) {
      expect(
        listOperatorServicesResponseSchema.safeParse({
          items: [bad],
          nextCursor: null,
        }).success,
      ).toBe(false);
    }
  });
});
