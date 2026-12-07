import { SERVICE_DESCRIPTION_MAX_LENGTH } from '@destrabe/shared';

/**
 * `behavior` del `KeyboardAvoidingView`. Con edge-to-edge (Expo SDK 58) Android
 * ya no redimensiona la ventana, así que también necesita `padding` (DCC-30).
 */
export function keyboardAvoidingBehavior(): 'padding' {
  return 'padding';
}

/** Mensaje de error de Descripción si pasa del máximo; `null` si es válida. */
export function descriptionError(text: string): string | null {
  if (text.length <= SERVICE_DESCRIPTION_MAX_LENGTH) return null;
  return `La descripción admite máximo ${SERVICE_DESCRIPTION_MAX_LENGTH} caracteres (lleva ${text.length}).`;
}
