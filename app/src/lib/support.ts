const COUNTRY_AND_NUMBER = /^\d{11,15}$/;

export function supportNumber(): string | null {
  const number = (process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP ?? '').replace(
    /[\s+-]/g,
    '',
  );
  return COUNTRY_AND_NUMBER.test(number) ? number : null;
}

export function supportUrl(serviceId?: string): string | null {
  const number = supportNumber();
  if (!number) return null;
  if (!serviceId) return `https://wa.me/${number}`;
  const text = `Hola. Me reportaron por no llegar al servicio ${serviceId} y quiero contarles qué pasó.`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
