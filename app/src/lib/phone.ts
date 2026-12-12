export function mobileDigits(text: string): string {
  const digits = text.replace(/\D/g, '');
  const local =
    digits.length > 10 && digits.startsWith('57') ? digits.slice(2) : digits;
  return local.slice(0, 10);
}

export function formatMobile(digits: string): string {
  return [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)]
    .filter(Boolean)
    .join(' ');
}

export function displayMobile(phoneNumber: string): string {
  return `+57 ${formatMobile(mobileDigits(phoneNumber))}`;
}

export function toE164(digits: string): string {
  return `+57${digits}`;
}
