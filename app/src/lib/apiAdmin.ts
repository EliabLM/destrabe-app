import {
  adminRefundCaseItemSchema,
  listAdminRefundCasesResponseSchema,
  type AdminRefundCaseItem,
  type ListAdminRefundCasesResponse,
  type RefundCaseStatus,
} from '@destrabe/shared';
import { api } from './api';

const PAGE_SIZE = 100;

export async function listAdminRefundCases(
  status: RefundCaseStatus,
  cursor?: string,
): Promise<ListAdminRefundCasesResponse> {
  const next = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
  const res = await api.get(
    `/api/admin/refund-cases?status=${status}&limit=${PAGE_SIZE}${next}`,
  );
  return listAdminRefundCasesResponseSchema.parse(res.data);
}

export async function closeRefundCase(
  id: string,
  note: string,
): Promise<AdminRefundCaseItem> {
  const res = await api.post(
    `/api/admin/refund-cases/${id}/close`,
    note ? { note } : {},
  );
  return adminRefundCaseItemSchema.parse(res.data);
}

export interface IssuedInvitation {
  token: string;
  expiresAt: string;
}

export async function issueOperatorInvitation(
  phoneNumber: string,
): Promise<IssuedInvitation> {
  const res = await api.post<IssuedInvitation>(
    '/api/admin/operator-invitations',
    { phoneNumber },
  );
  return res.data;
}
