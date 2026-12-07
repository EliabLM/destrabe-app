import { QUOTE_AMOUNT_MAX_COP, QUOTE_AMOUNT_MIN_COP } from '@destrabe/shared';
import { formatCop } from './format';

/** Deja solo los dígitos: quita separadores de miles, espacios y letras. */
export function digitsOnly(text: string): string {
  return text.replace(/\D/g, '');
}

/** Importe entero del texto escrito, o `null` si no hay dígitos. */
export function parseAmount(text: string): number | null {
  const digits = digitsOnly(text);
  return digits ? Number.parseInt(digits, 10) : null;
}

/** Mensaje si el importe está fuera del rango que acepta el backend; si no, `null`. */
export function amountRangeMessage(amount: number): string | null {
  if (amount >= QUOTE_AMOUNT_MIN_COP && amount <= QUOTE_AMOUNT_MAX_COP) {
    return null;
  }
  return `El importe debe estar entre ${formatCop(QUOTE_AMOUNT_MIN_COP)} y ${formatCop(QUOTE_AMOUNT_MAX_COP)}.`;
}

/** Aviso breve tras enviar: `replaced` es true cuando el backend respondió 200. */
export function quoteSuccessMessage(replaced: boolean): {
  title: string;
  text: string;
} {
  return {
    title: replaced ? 'Cotización actualizada.' : 'Cotización enviada.',
    text: 'El cliente ya puede verla.',
  };
}

/** 409 `OPERATOR_NOT_AVAILABLE`: hay que marcarse disponible antes de cotizar. */
export function isOperatorNotAvailable(err: unknown): boolean {
  const response = (
    err as { response?: { status?: number; data?: { code?: unknown } } }
  )?.response;
  return (
    response?.status === 409 && response.data?.code === 'OPERATOR_NOT_AVAILABLE'
  );
}
