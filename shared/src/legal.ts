export const TERMS_VERSION = '2026-12-06';

export type LegalDocSlug = 'privacidad' | 'terminos';

export const LEGAL_DOCS: Record<LegalDocSlug, { file: string; title: string }> =
  {
    privacidad: { file: 'aviso-privacidad.md', title: 'Aviso de privacidad' },
    terminos: { file: 'terminos-uso.md', title: 'Términos de uso' },
  };

export function legalPath(slug: LegalDocSlug): string {
  return `/legal/${slug}`;
}
