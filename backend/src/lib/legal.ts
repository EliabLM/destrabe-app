import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LEGAL_DOCS, type LegalDocSlug } from '@destrabe/shared';

// backend/{src,dist}/lib → raíz del repo (o /srv en la imagen) → docs/legal.
const LEGAL_DIR = resolve(__dirname, '../../../docs/legal');

export function isLegalSlug(value: string): value is LegalDocSlug {
  return Object.prototype.hasOwnProperty.call(LEGAL_DOCS, value);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Escapa el texto y aplica negritas y enlaces relativos (`/ruta`). */
function inline(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((\/[^)\s]*)\)/g, '<a href="$2">$1</a>');
}

/**
 * Colores y tipografía de la app (`app/global.css`). Las fuentes se usan si el
 * teléfono las tiene: la página no carga nada de terceros. El primer párrafo es
 * la marca de plantilla y la cita, la nota de borrador.
 */
const STYLE = `
:root{color-scheme:light}
body{font-family:Inter,system-ui,sans-serif;max-width:42rem;margin:0 auto;padding:1rem;font-size:16px;line-height:1.5;background:#F4F6F8;color:#111827}
h1,h2{font-family:Archivo,system-ui,sans-serif;line-height:1.25}
h1{font-size:24px}
h2{font-size:18px;margin-top:1.5rem}
h1+p{font-size:13px;color:#4B5563}
a{color:#0B4DB3}
body>p:first-child,blockquote{margin:1rem 0;padding:.75rem 1rem;border-radius:8px;background:#FFF1D1;color:#7A4B00;font-size:14px}
`;

/** Markdown mínimo (títulos, listas, citas y párrafos) a una página HTML. */
export function renderLegalHtml(title: string, markdown: string): string {
  const out: string[] = [];
  let list = false;
  const closeList = () => {
    if (list) out.push('</ul>');
    list = false;
  };
  for (const raw of markdown.split('\n')) {
    const line = raw.trimEnd();
    const item = /^- (.*)$/.exec(line);
    if (item) {
      if (!list) out.push('<ul>');
      list = true;
      out.push(`<li>${inline(item[1])}</li>`);
      continue;
    }
    closeList();
    const heading = /^(#{1,2}) (.*)$/.exec(line);
    if (heading) {
      const n = heading[1].length;
      out.push(`<h${n}>${inline(heading[2])}</h${n}>`);
    } else if (line.startsWith('> ')) {
      out.push(`<blockquote>${inline(line.slice(2))}</blockquote>`);
    } else if (line.trim()) {
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  closeList();
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head><body>
${out.join('\n')}
</body></html>
`;
}

export function loadLegalHtml(slug: LegalDocSlug): string {
  const doc = LEGAL_DOCS[slug];
  const markdown = readFileSync(resolve(LEGAL_DIR, doc.file), 'utf8');
  return renderLegalHtml(doc.title, markdown);
}
