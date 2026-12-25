import { env } from '../lib/env';
import { PaymentGateway, StubPaymentGateway } from './paymentGateway';
import { WompiPaymentGateway } from './wompiGateway';

function wompiGateway(): WompiPaymentGateway {
  const publicKey = env.WOMPI_PUBLIC_KEY;
  const integritySecret = env.WOMPI_INTEGRITY_SECRET;
  const eventsSecret = env.WOMPI_EVENTS_SECRET;
  const privateKey = env.WOMPI_PRIVATE_KEY;
  if (!publicKey || !integritySecret || !eventsSecret || !privateKey) {
    throw new Error('Wompi keys are not configured');
  }
  return new WompiPaymentGateway({
    publicKey,
    integritySecret,
    eventsSecret,
    privateKey,
    returnUrl: `${env.BETTER_AUTH_URL.replace(/\/+$/, '')}/payments/return`,
  });
}

export function getPaymentGateway(gateway?: string): PaymentGateway {
  const g = gateway ?? env.PAYMENT_GATEWAY;
  if (g === 'stub') return new StubPaymentGateway();
  if (g === 'wompi') return wompiGateway();
  throw new Error(`Unknown payment gateway: ${g}`);
}
