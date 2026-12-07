import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';
import typography from './typography.json';

// `tailwind-merge` no conoce los nombres del tema: sin esto toma `text-h2` por un
// color y `font-medium` por un peso.
const twMerge = extendTailwindMerge({
  override: { classGroups: { 'font-weight': [] } },
  extend: {
    classGroups: {
      'font-size': [{ text: Object.keys(typography.fontSize) }],
      'font-family': [{ font: Object.keys(typography.fontFamily) }],
    },
  },
});

/** Une clases de Tailwind; en un conflicto gana la última. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
