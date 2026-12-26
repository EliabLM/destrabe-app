import {
  NO_SHOW_MARGIN_MINUTES,
  QUOTE_AMOUNT_MAX_COP,
  QUOTE_AMOUNT_MIN_COP,
  QUOTE_ARRIVAL_MAX_MINUTES,
  QUOTE_ARRIVAL_MIN_MINUTES,
} from '@destrabe/shared';
import { formatCop } from './format';

export function digitsOnly(text: string): string {
  return text.replace(/\D/g, '');
}

export function parseAmount(text: string): number | null {
  const digits = digitsOnly(text);
  return digits ? Number.parseInt(digits, 10) : null;
}

export function amountRangeMessage(amount: number): string | null {
  if (amount < QUOTE_AMOUNT_MIN_COP) {
    return `La cotización mínima es de ${formatCop(QUOTE_AMOUNT_MIN_COP)}.`;
  }
  if (amount > QUOTE_AMOUNT_MAX_COP) {
    return `La cotización máxima es de ${formatCop(QUOTE_AMOUNT_MAX_COP)}.`;
  }
  return null;
}

export const MINUTES_MISSING_MESSAGE = `Indique en cuánto llega. Con ese tiempo, más ${NO_SHOW_MARGIN_MINUTES} minutos, el cliente puede reportar si no llegó.`;

export function minutesRangeMessage(minutes: number): string | null {
  if (minutes < QUOTE_ARRIVAL_MIN_MINUTES) {
    return `El tiempo mínimo es de ${QUOTE_ARRIVAL_MIN_MINUTES} minutos.`;
  }
  if (minutes > QUOTE_ARRIVAL_MAX_MINUTES) {
    return `El tiempo máximo es de ${QUOTE_ARRIVAL_MAX_MINUTES} minutos.`;
  }
  return null;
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

export const WITHDRAWN_MESSAGE = {
  title: 'Se retiró del servicio.',
  text: 'Ya puede cotizar otros.',
};

export function isOperatorNotAvailable(err: unknown): boolean {
  const response = (
    err as { response?: { status?: number; data?: { code?: unknown } } }
  )?.response;
  return (
    response?.status === 409 && response.data?.code === 'OPERATOR_NOT_AVAILABLE'
  );
}
