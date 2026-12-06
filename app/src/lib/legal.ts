import type { LegalDocSlug } from '@destrabe/shared';

export const TERMS_REQUIRED_MESSAGE = '';
export function canRequestOtp(_accepted: boolean): boolean {
  return true;
}
export function legalUrl(_base: string, _slug: LegalDocSlug): string {
  return '';
}
