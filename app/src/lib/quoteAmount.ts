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

/** Aviso tras enviar: `replaced` es true cuando el backend respondió 200. */
export function quoteSuccessMessage(replaced: boolean): {
  title: string;
  text: string;
} {
  return replaced
    ? {
        title: 'Cotización actualizada',
        text: 'Tu cotización se actualizó con el nuevo importe.',
      }
    : {
        title: 'Cotización enviada',
        text: 'El cliente podrá ver tu propuesta.',
      };
}

/** Mensaje en español para el 409 `OPERATOR_NOT_AVAILABLE`; otros errores, `null`. */
export function quoteErrorMessage(err: unknown): string | null {
  const response = (
    err as { response?: { status?: number; data?: { code?: unknown } } }
  )?.response;
  if (
    response?.status === 409 &&
    response.data?.code === 'OPERATOR_NOT_AVAILABLE'
  ) {
    return 'Debes marcarte como disponible para cotizar.';
  }
  return null;
}
