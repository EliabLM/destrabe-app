import { env } from '../lib/env';
import { PaymentGateway, StubPaymentGateway } from './paymentGateway';
import { WompiPaymentGateway } from './wompiGateway';

function wompiGateway(): WompiPaymentGateway {
  const publicKey = env.WOMPI_PUBLIC_KEY;
  const integritySecret = env.WOMPI_INTEGRITY_SECRET;
  const eventsSecret = env.WOMPI_EVENTS_SECRET;
  if (!publicKey || !integritySecret || !eventsSecret) {
    throw new Error('Wompi keys are not configured');
  }
  return new WompiPaymentGateway({ publicKey, integritySecret, eventsSecret });
}

export function getPaymentGateway(gateway?: string): PaymentGateway {
  const g = gateway ?? env.PAYMENT_GATEWAY;
  if (g === 'stub') return new StubPaymentGateway();
  if (g === 'wompi') return wompiGateway();
  throw new Error(`Unknown payment gateway: ${g}`);
}
