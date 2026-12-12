import { QUOTE_AMOUNT_MAX_COP, QUOTE_AMOUNT_MIN_COP } from '@destrabe/shared';
import { formatCop } from './format';

export function digitsOnly(text: string): string {
  return text.replace(/\D/g, '');
}

export function parseAmount(text: string): number | null {
  const digits = digitsOnly(text);
  return digits ? Number.parseInt(digits, 10) : null;
}

export function amountRangeMessage(amount: number): string | null {
  if (amount >= QUOTE_AMOUNT_MIN_COP && amount <= QUOTE_AMOUNT_MAX_COP) {
    return null;
  }
  return `El importe debe estar entre ${formatCop(QUOTE_AMOUNT_MIN_COP)} y ${formatCop(QUOTE_AMOUNT_MAX_COP)}.`;
}

export function quoteSuccessMessage(replaced: boolean): {
  title: string;
  text: string;
} {
  return {
    title: replaced ? 'Cotización actualizada.' : 'Cotización enviada.',
    text: 'El cliente ya puede verla.',
  };
}

export function isOperatorNotAvailable(err: unknown): boolean {
  const response = (
    err as { response?: { status?: number; data?: { code?: unknown } } }
  )?.response;
  return (
    response?.status === 409 && response.data?.code === 'OPERATOR_NOT_AVAILABLE'
  );
}
