import tseslint from 'typescript-eslint';
import {
  ARCHIVOS,
  IGNORADOS,
  NOMBRE_REGLA,
  plugin,
} from './scripts/eslint/sin-comentarios.mjs';

export default tseslint.config(
  { ignores: IGNORADOS },
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ARCHIVOS,
    plugins: { destrabe: plugin },
    rules: { [NOMBRE_REGLA]: 'error' },
  },
);
