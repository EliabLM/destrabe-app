import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';
import typography from './typography.json';

const twMerge = extendTailwindMerge({
  override: { classGroups: { 'font-weight': [] } },
  extend: {
    classGroups: {
      'font-size': [{ text: Object.keys(typography.fontSize) }],
      'font-family': [{ font: Object.keys(typography.fontFamily) }],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
