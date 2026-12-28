import { toUserMessage } from './userMessage';

interface SafeParseSchema {
  safeParse(value: unknown):
    | { success: true }
    | {
        success: false;
        error: { issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey> }> };
      };
}

const FIELD_LABELS: Record<string, string> = {
  originLat: 'Latitud de origen (entre -90 y 90)',
  originLng: 'Longitud de origen (entre -180 y 180)',
  destLat: 'Latitud de destino (entre -90 y 90)',
  destLng: 'Longitud de destino (entre -180 y 180)',
  lastLatitude: 'Latitud (entre -90 y 90)',
  lastLongitude: 'Longitud (entre -180 y 180)',
  description: 'Descripción (máximo 500 caracteres)',
  vehicleType: 'Tipo de vehículo',
  vehicleDescription: 'Marca y línea (máximo 60 caracteres)',
  photoUrl: 'Foto: la URL debe empezar por https://',
  truckType: 'Tipo de vehículo (máximo 60 caracteres)',
  licensePlate: 'Placa (formato AAA123 o AAA12B)',
};

export function validationMessage(
  schema: SafeParseSchema,
  payload: unknown,
): string | null {
  const result = schema.safeParse(payload);
  if (result.success) return null;
  const fields = [
    ...new Set(result.error.issues.map((issue) => String(issue.path[0]))),
  ];
  return `Revise estos campos:\n${fields
    .map((field) => `• ${FIELD_LABELS[field] ?? field}`)
    .join('\n')}`;
}

export function apiErrorMessage(err: unknown, fallback: string): string {
  return toUserMessage(err, fallback);
}
