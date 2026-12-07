import { z } from 'zod';

const API_URL_MESSAGE = 'Falta EXPO_PUBLIC_API_URL o no es una URL válida.';

const envSchema = z.object({
  EXPO_PUBLIC_API_URL: z.string(API_URL_MESSAGE).url(API_URL_MESSAGE),
  // Opcional: sin token, el mapa muestra un marcador de posición.
  EXPO_PUBLIC_MAPBOX_TOKEN: z.string().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

let cached: AppEnv | null = null;

export function loadEnv():
  { ok: true; env: AppEnv } | { ok: false; missing: string } {
  if (cached) return { ok: true, env: cached };

  const parsed = envSchema.safeParse({
    EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
    EXPO_PUBLIC_MAPBOX_TOKEN: process.env.EXPO_PUBLIC_MAPBOX_TOKEN,
  });

  if (!parsed.success) {
    const missing = parsed.error.issues[0]?.message ?? 'Unknown env error';
    return { ok: false, missing };
  }

  cached = parsed.data;
  return { ok: true, env: cached };
}
