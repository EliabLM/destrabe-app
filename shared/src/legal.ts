/** Versión vigente de los textos legales (aviso de privacidad y términos). */
export const TERMS_VERSION = '2026-12-06';

export type LegalDocSlug = 'privacidad' | 'terminos';

/** Textos legales: archivo en `docs/legal/` y título público. */
export const LEGAL_DOCS: Record<LegalDocSlug, { file: string; title: string }> =
  {
    privacidad: { file: 'aviso-privacidad.md', title: 'Aviso de privacidad' },
    terminos: { file: 'terminos-uso.md', title: 'Términos de uso' },
  };

/** Ruta pública (sin sesión) de cada texto en el backend. */
export function legalPath(slug: LegalDocSlug): string {
  return `/legal/${slug}`;
}
