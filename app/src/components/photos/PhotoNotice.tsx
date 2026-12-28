import * as React from 'react';
import { Alert } from '../ui/alert';

export const PHOTO_NOTICE =
  'La verán los operadores cercanos. Evite que salgan personas o la placa.';

export function PhotoNotice() {
  return <Alert variant="warning">{PHOTO_NOTICE}</Alert>;
}
