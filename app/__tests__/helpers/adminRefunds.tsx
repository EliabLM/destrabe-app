import React from 'react';
import { render } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole, type AdminRefundCaseItem } from '@destrabe/shared';
import { RootNavigator } from '../../src/navigation/RootStack';
import { authStore } from '../../src/stores/authStore';

const LIST = 'GET /api/admin/refund-cases';
export const PENDING = `${LIST}?status=PENDING&limit=100`;
export const DONE = `${LIST}?status=DONE&limit=100`;

const local = (day: number, hour: number, minute: number) =>
  new Date(2026, 11, day, hour, minute).toISOString();

export const refundCase = (
  extra: Partial<AdminRefundCaseItem> = {},
): AdminRefundCaseItem => ({
  id: 'cmjk2x9d40001qz8r7f3k9q',
  serviceId: 's1',
  amount: 12000,
  currency: 'COP',
  reason: 'LATE',
  status: 'PENDING',
  createdAt: local(19, 10, 12),
  dueDate: '2026-12-23',
  clientPhone: '+573005550177',
  reference: 'DTB-0412-7F3K9Q',
  transactionId: '15113-1766762000-00001',
  clientReports: 0,
  operatorReports: null,
  closedAt: null,
  closedBy: null,
  note: null,
  ...extra,
});

export const recentCase = refundCase({
  id: 'cmjk2x9d40002qz8raaabbb',
  amount: 9500,
  reason: 'OPERATOR_CANCELLED',
  createdAt: local(25, 16, 1),
  dueDate: '2026-12-30',
});

export const doneCase = refundCase({
  id: 'cmjk2x9d40003qz8rcccddd',
  amount: 9500,
  reason: 'OPERATOR_CANCELLED',
  status: 'DONE',
  createdAt: local(16, 9, 0),
  dueDate: '2026-12-21',
  closedAt: local(17, 11, 0),
  closedBy: { id: 'admin-1', name: null },
  note: 'Nequi, confirmado por teléfono.',
});

export const page = (
  items: AdminRefundCaseItem[],
  nextCursor: string | null = null,
): [number, unknown] => [200, { items, nextCursor }];

export function useDecember25() {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 11, 25, 17, 0) });
  });
  afterEach(() => {
    jest.useRealTimers();
  });
}

export async function openAdmin() {
  authStore.setState({
    token: 'token-1',
    user: { id: 'admin-1', phone: '+573001112233', role: UserRole.ADMIN },
    hydrated: true,
    profileReady: false,
    sessionError: null,
  });
  await render(
    <NavigationContainer>
      <RootNavigator />
    </NavigationContainer>,
  );
}
