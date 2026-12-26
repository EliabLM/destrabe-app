import {
  listAdminRefundCasesResponseSchema,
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
