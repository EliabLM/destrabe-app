import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = new URL('../', import.meta.url);
const { expo } = JSON.parse(readFileSync(new URL('app.json', app), 'utf8'));
const css = readFileSync(new URL('global.css', app), 'utf8');

function themeHex(token: string): string {
  const match = css.match(
    new RegExp(`--${token}:[^;]*;\\s*/\\* (#[0-9A-F]{6})`),
  );
  return match![1]!;
}

function png(path: string) {
  const data = readFileSync(new URL(path, app));
  return {
    signature: data.toString('latin1', 1, 4),
    width: data.readUInt32BE(16),
    height: data.readUInt32BE(20),
    hasAlpha: data[25] === 4 || data[25] === 6 || data.includes('tRNS'),
  };
}

const splash = expo.plugins.find(
  (plugin: unknown) =>
    Array.isArray(plugin) && plugin[0] === 'expo-splash-screen',
)[1];

describe('logo de la app (#175)', () => {
  it.each([
    ['icono', () => expo.icon, './assets/icon.png'],
    [
      'primer plano adaptable',
      () => expo.android.adaptiveIcon.foregroundImage,
      './assets/adaptive-icon.png',
    ],
    [
      'icono con tema',
      () => expo.android.adaptiveIcon.monochromeImage,
      './assets/adaptive-icon-monochrome.png',
    ],
    ['imagen de arranque', () => splash.image, './assets/splash-icon.png'],
  ])('declara el %s como PNG de 1024 × 1024', (_name, declared, path) => {
    expect(declared()).toBe(path);
    expect(png(path)).toMatchObject({
      signature: 'PNG',
      width: 1024,
      height: 1024,
    });
  });

  it('el icono no tiene transparencia', () => {
    expect(png('./assets/icon.png').hasAlpha).toBe(false);
  });

  it('usa el amarillo y el asfalto del tema', () => {
    expect(expo.android.adaptiveIcon.backgroundColor).toBe(themeHex('primary'));
    expect(splash).toMatchObject({
      imageWidth: 120,
      backgroundColor: themeHex('asfalto'),
    });
  });
});
