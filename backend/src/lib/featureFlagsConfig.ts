import { z } from 'zod';
import {
  FEATURE_FLAGS,
  isFeatureFlag,
  type FeatureFlag,
} from '@destrabe/shared';
import { logger } from './logger';

const log = logger.child({ module: 'featureFlags' });

export type FlagMode = 'off' | 'allowlist' | 'all';

export interface FlagRule {
  mode: FlagMode;
  users: string[];
}

export type FeatureFlagsConfig = Partial<Record<FeatureFlag, FlagRule>>;

const E164 = /^\+[1-9]\d{7,14}$/;
const PHONE_WITHOUT_PLUS = /^\d{10,15}$/;

const userEntry = z
  .string()
  .trim()
  .min(1, 'usuario vacío')
  .refine((v) => !v.startsWith('+') || E164.test(v), {
    message: 'teléfono no está en formato E.164 (ej. +573001234567)',
  })
  .refine((v) => !PHONE_WITHOUT_PLUS.test(v), {
    message:
      'parece un teléfono sin el + del E.164 (ej. +573001234567); los ids de usuario no son solo dígitos',
  });

const ruleSchema = z.union([
  z.enum(['off', 'all']).transform((mode) => ({ mode, users: [] })),
  z
    .object({
      mode: z.enum(['off', 'allowlist', 'all']),
      users: z.array(userEntry).default([]),
    })
    .strict(),
]);

const configSchema = z.record(z.string(), ruleSchema);

export function parseFeatureFlagsConfig(
  raw: string | undefined,
  warn: (msg: string) => void = (msg) => log.warn(msg),
): FeatureFlagsConfig {
  if (raw === undefined || raw.trim() === '') return {};

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `FEATURE_FLAGS no es JSON válido: ${(err as Error).message}`,
    );
  }

  const result = configSchema.safeParse(json);
  if (!result.success) {
    const detail = result.error.issues
      .map((i) => `${i.path.map(String).join('.') || '(raíz)'}: ${i.message}`)
      .join('; ');
    throw new Error(`FEATURE_FLAGS inválida: ${detail}`);
  }

  const config: FeatureFlagsConfig = {};
  for (const [name, rule] of Object.entries(result.data)) {
    if (!isFeatureFlag(name)) {
      warn(
        `FEATURE_FLAGS: flag desconocido "${name}" ignorado. Válidos: ${FEATURE_FLAGS.join(', ')}`,
      );
      continue;
    }
    config[name] = rule as FlagRule;
  }
  return config;
}
