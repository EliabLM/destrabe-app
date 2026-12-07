import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);

/** Variables `--nombre: H S% L%;` de `global.css`, como RGB de 0 a 1. */
function themeColors(): Record<string, number[]> {
  const css = readFileSync(new URL('../global.css', import.meta.url), 'utf8');
  const colors: Record<string, number[]> = {};
  for (const [, name, h, s, l] of css.matchAll(
    /--([\w-]+):\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/g,
  )) {
    const light = Number(l) / 100;
    const a = (Number(s) / 100) * Math.min(light, 1 - light);
    colors[name!] = [0, 8, 4].map((n) => {
      const k = (n + Number(h) / 30) % 12;
      return light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    });
  }
  return colors;
}

function contrast(a: number[], b: number[]): number {
  const luminance = (rgb: number[]) => {
    const [r, g, bl] = rgb.map((c) =>
      c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const TEXT_PAIRS = [
  ['foreground', 'background'],
  ['card-foreground', 'card'],
  ['muted-foreground', 'background'],
  ['muted-foreground', 'card'],
  ['muted-foreground', 'muted'],
  ['primary-foreground', 'primary'],
  ['primary-foreground', 'primary-pressed'],
  ['foreground', 'secondary'],
  ['destructive-foreground', 'destructive'],
  ['info-foreground', 'info'],
  ['success-foreground', 'success'],
  ['warning-foreground', 'warning'],
  ['neutral-foreground', 'neutral'],
  ['danger-foreground', 'danger'],
  ['ring', 'background'],
] as const;

describe('tema del Design (#130)', () => {
  it.each(TEXT_PAIRS)('%s sobre %s cumple AA (4,5:1)', (text, surface) => {
    const colors = themeColors();
    expect(contrast(colors[text]!, colors[surface]!)).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it.each(['background', 'card'])(
    'el borde de los campos se distingue de %s (3:1)',
    (surface) => {
      const colors = themeColors();
      expect(contrast(colors.input!, colors[surface]!)).toBeGreaterThanOrEqual(
        3,
      );
    },
  );

  it('el texto deshabilitado y de ejemplo se lee sobre la tarjeta', () => {
    const colors = themeColors();
    expect(
      contrast(colors['disabled-foreground']!, colors.card!),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('el interruptor encendido se distingue de la tarjeta (3:1)', () => {
    const colors = themeColors();
    expect(contrast(colors['switch-on']!, colors.card!)).toBeGreaterThanOrEqual(
      3,
    );
  });

  it('Tailwind expone cada color del tema y solo colores definidos', () => {
    const config = require('../tailwind.config.js');
    const used = [
      ...JSON.stringify(config.theme.extend.colors).matchAll(
        /var\(--([\w-]+)\)/g,
      ),
    ].map((m) => m[1]!);
    expect([...new Set(used)].sort()).toEqual(
      Object.keys(themeColors()).sort(),
    );
  });
});
