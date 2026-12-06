import { legalPath, type LegalDocSlug } from '@destrabe/shared';

export const TERMS_REQUIRED_MESSAGE =
  'Debes aceptar los términos de uso y el aviso de privacidad para continuar.';

/** El OTP solo se pide con la casilla de aceptación marcada (nunca premarcada). */
export function canRequestOtp(accepted: boolean): boolean {
  return accepted;
}

/** URL pública del texto legal en el backend. */
export function legalUrl(baseUrl: string, slug: LegalDocSlug): string {
  return `${baseUrl.replace(/\/+$/, '')}${legalPath(slug)}`;
}
