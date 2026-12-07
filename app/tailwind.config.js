/* eslint-disable @typescript-eslint/no-require-imports */
// Tokens del Design (#130). Los colores están en `global.css` y la tipografía en
// `src/lib/typography.json` (cada familia trae su peso).
// El espaciado es la escala de Tailwind (pasos de 4 px, ver `metro.config.js`).
const { hairlineWidth } = require('nativewind/theme');
const { fontFamily, fontSize } = require('./src/lib/typography.json');

const color = (name) => `hsl(var(--${name}))`;
const pair = (name) => ({
  DEFAULT: color(name),
  foreground: color(`${name}-foreground`),
});

module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        background: color('background'),
        foreground: color('foreground'),
        card: pair('card'),
        muted: pair('muted'),
        border: color('border'),
        input: color('input'),
        ring: color('ring'),
        primary: { ...pair('primary'), pressed: color('primary-pressed') },
        secondary: {
          DEFAULT: color('secondary'),
          foreground: color('foreground'),
        },
        asfalto: color('asfalto'),
        'disabled-foreground': color('disabled-foreground'),
        'switch-on': color('switch-on'),
        destructive: pair('destructive'),
        info: pair('info'),
        success: pair('success'),
        warning: pair('warning'),
        neutral: pair('neutral'),
        danger: pair('danger'),
      },
      borderRadius: { sm: '8px', md: '12px', lg: '16px', xl: '24px' },
      borderWidth: { hairline: hairlineWidth() },
      boxShadow: {
        card: '0px 1px 3px rgba(17, 24, 39, 0.1)',
        sheet: '0px -8px 24px rgba(17, 24, 39, 0.16)',
        dialog: '0px 12px 32px rgba(0, 0, 0, 0.25)',
      },
      fontFamily,
      fontSize,
      minHeight: { touch: '44px' },
    },
  },
  // `font-medium` y `font-semibold` eligen una familia; con un `fontWeight`
  // encima, Android falsea el peso o cae en la fuente del sistema.
  corePlugins: { fontWeight: false },
  plugins: [require('tailwindcss-animate')],
};
