export function canCompleteService(
  payment: { status: string } | null | undefined,
): boolean {
  return payment?.status === 'CONFIRMED';
}
