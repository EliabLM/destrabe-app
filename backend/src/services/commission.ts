export function calculateCommission(
  amount: number,
  rate: number,
): { commission: number; operatorAmount: number } {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new RangeError('amount must be a non-negative integer (COP)');
  }
  if (!Number.isInteger(rate) || rate < 0 || rate > 100) {
    throw new RangeError('rate must be an integer between 0 and 100');
  }
  const commission = Math.round((amount * rate) / 100);
  const operatorAmount = amount - commission;
  return { commission, operatorAmount };
}
