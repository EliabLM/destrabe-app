export const T0 = new Date(2026, 11, 25, 15, 58).getTime();
export const MINUTE = 60_000;
export const iso = (ms: number) => new Date(ms).toISOString();

export const paidService = (extra: object = {}) => ({
  id: 's1',
  type: 'BREAKDOWN',
  status: 'ACTIVE',
  originLat: 10.4236,
  originLng: -75.5478,
  description: 'El carro no prende.',
  createdAt: iso(T0 - 16 * MINUTE),
  acceptedQuoteId: 'q1',
  operator: {
    name: 'Jorge Restrepo',
    truckType: 'Grúa de plataforma',
    phoneNumber: '+573005550142',
    licensePlate: 'TKM482',
  },
  payment: {
    id: 'p1',
    status: 'CONFIRMED',
    amount: 95000,
    commission: 9500,
    operatorAmount: 85500,
  },
  refund: null,
  refundCases: [],
  noShowReport: null,
  cancelledBy: null,
  ...extra,
});

export const paidQuotes = [
  {
    id: 'q1',
    amount: 95000,
    commission: 9500,
    operatorAmount: 85500,
    estimatedMinutes: 25,
    note: null,
    operator: { truckType: 'Grúa de plataforma', rating: 0 },
  },
];

export const refundCase = (extra: object = {}) => ({
  id: 'case-1',
  amount: 9500,
  currency: 'COP',
  reason: 'OPERATOR_CANCELLED',
  status: 'PENDING',
  createdAt: iso(T0),
  closedAt: null,
  dueDate: '2026-12-30',
  ...extra,
});
