import { z } from 'zod';

export const FEATURE_FLAGS = [
  'pagoSimulado',
  'ubicacionGps',
  'reintentoPago',
  'serviciosOperador',
] as const;

export type FeatureFlag = (typeof FEATURE_FLAGS)[number];

export function isFeatureFlag(value: unknown): value is FeatureFlag {
  return (
    typeof value === 'string' &&
    (FEATURE_FLAGS as readonly string[]).includes(value)
  );
}

export const meFeaturesResponseSchema = z.object({
  features: z.array(z.string()).transform((list) => list.filter(isFeatureFlag)),
});

export type MeFeaturesResponse = { features: FeatureFlag[] };
