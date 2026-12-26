const CODE_MESSAGES: Record<string, string> = {
  INVALID_PHONE_NUMBER:
    'Ingrese un número móvil colombiano (+57 3XX XXX XXXX).',
  TOO_MANY_OTP_REQUESTS:
    'Demasiados intentos. Espere unos minutos antes de pedir otro código.',
  SMS_DAILY_CAP_REACHED:
    'Se alcanzó el límite diario de códigos. Inténtelo mañana.',
  SMS_TEMPORARILY_UNAVAILABLE:
    'No pudimos enviar el código ahora. Inténtelo en unos minutos.',
  OTP_LOGIN_RESTRICTED:
    'Por ahora el ingreso está limitado a cuentas de prueba.',
  INVALID_OTP: 'El código es incorrecto. Revíselo o pida uno nuevo.',
  OTP_EXPIRED: 'El código venció. Pida uno nuevo.',
  TOO_MANY_ATTEMPTS: 'Demasiados intentos. Pida un código nuevo.',
  TERMS_NOT_ACCEPTED: 'Debe aceptar los términos y el aviso de privacidad.',
  RATE_LIMITED: 'Demasiadas solicitudes. Inténtelo más tarde.',
  VALIDATION_ERROR: 'Revise los datos ingresados.',
  BAD_REQUEST: 'Revise los datos ingresados.',
  INVALID_TRANSITION: 'Esta acción ya no está disponible para el servicio.',
  INVALID_INVITATION: 'La invitación no es válida o ya se usó.',
  PROFILE_ALREADY_EXISTS: 'Ya tiene un perfil creado.',
  OPERATOR_PROFILE_REQUIRED: 'Primero complete su perfil de operador.',
  OPERATOR_NOT_AVAILABLE: 'Debe estar disponible para enviar cotizaciones.',
  ALREADY_ACCEPTED: 'Este servicio ya aceptó otra cotización.',
  QUOTE_CHANGED: 'La cotización cambió. Revísela antes de aceptar.',
  SERVICE_EXPIRED: 'El servicio venció.',
  NOT_FOUND: 'No encontramos lo que busca.',
  FORBIDDEN: 'No tiene permiso para hacer esto.',
  UNAUTHORIZED: 'Su sesión expiró. Inicie sesión de nuevo.',
  PAYMENT_PENDING: 'El pago debe confirmarse antes de completar el servicio.',
  REPORT_TOO_EARLY:
    'Todavía no puede reportar al operador. Espere a la hora indicada.',
  NOT_REPORTABLE:
    'Ya no puede reportar al operador: el servicio no está activo.',
  PAYMENT_EXPIRED: 'Se venció el plazo para pagar la reserva.',
  ALREADY_PROCESSED: 'Este pago ya fue procesado.',
  PAYMENT_GATEWAY_ERROR:
    'No pudimos comunicarnos con la pasarela de pagos. Inténtelo en unos minutos.',
  INTERNAL_ERROR: 'El servidor no respondió. Inténtelo más tarde.',
};

const STATUS_MESSAGES: Record<number, string> = {
  401: 'Su sesión expiró. Inicie sesión de nuevo.',
  403: 'No tiene permiso para hacer esto.',
  404: 'No encontramos lo que busca.',
  429: 'Demasiadas solicitudes. Inténtelo más tarde.',
};

export const OFFLINE_MESSAGE =
  'Sin conexión. Revise su internet e inténtelo de nuevo.';
const GENERIC_MESSAGE = 'No pudimos hacerlo. Inténtelo de nuevo.';

interface ErrorLike {
  isAxiosError?: boolean;
  response?: { status?: number; data?: { code?: unknown } };
}

export function errorCode(err: unknown): string | undefined {
  const code = ((err ?? {}) as ErrorLike).response?.data?.code;
  return typeof code === 'string' ? code : undefined;
}

export function nextStep(err: unknown): string {
  const message = toUserMessage(err, 'Inténtelo de nuevo.');
  return message === OFFLINE_MESSAGE
    ? 'Revise su internet e inténtelo de nuevo.'
    : message;
}

export function toUserMessage(err: unknown, fallback?: string): string {
  const e = (err ?? {}) as ErrorLike;
  if (e.isAxiosError && !e.response) return OFFLINE_MESSAGE;
  const code = errorCode(err);
  if (code && CODE_MESSAGES[code]) {
    return CODE_MESSAGES[code];
  }
  const status = e.response?.status;
  if (typeof status === 'number') {
    if (STATUS_MESSAGES[status]) return STATUS_MESSAGES[status];
    if (status >= 500) return 'El servidor no respondió. Inténtelo más tarde.';
  }
  return fallback ?? GENERIC_MESSAGE;
}
