import { legalPath, type LegalDocSlug } from '@destrabe/shared';

export const TERMS_REQUIRED_MESSAGE =
  'Debe aceptar los términos de uso y el aviso de privacidad para continuar.';

export function canRequestOtp(accepted: boolean): boolean {
  return accepted;
}

export function legalUrl(baseUrl: string, slug: LegalDocSlug): string {
  return `${baseUrl.replace(/\/+$/, '')}${legalPath(slug)}`;
}
