import {
  SERVICE_DESCRIPTION_MAX_LENGTH,
  SERVICE_REFERENCE_MAX_LENGTH,
} from '@destrabe/shared';

export function keyboardAvoidingBehavior(): 'padding' {
  return 'padding';
}

export function descriptionError(text: string): string | null {
  if (text.length <= SERVICE_DESCRIPTION_MAX_LENGTH) return null;
  return `La descripción admite máximo ${SERVICE_DESCRIPTION_MAX_LENGTH} caracteres (lleva ${text.length}).`;
}

export function referenceError(text: string): string | null {
  const over = text.length - SERVICE_REFERENCE_MAX_LENGTH;
  return over > 0
    ? `Máximo ${SERVICE_REFERENCE_MAX_LENGTH} caracteres. Quite ${over}.`
    : null;
}
