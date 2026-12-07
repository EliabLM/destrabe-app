// Formato es-CO de la app (#130). Sin `Intl`: Hermes y Node dan el mismo texto.

const MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sept',
  'oct',
  'nov',
  'dic',
];

/** Pesos sin decimales y con punto de miles: `95000` → `$95.000`. */
export function formatCop(amount: number): string {
  const rounded = Math.round(Math.abs(amount));
  const digits = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${amount < 0 && rounded > 0 ? '-' : ''}$${digits}`;
}

/**
 * `Hoy · 3:42 p. m.` si la fecha es de hoy y `2-dic-2026` si no, en la hora del
 * teléfono. Una fecha ilegible da `''`.
 */
export function formatDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  if (date.toDateString() !== now.toDateString()) {
    return `${date.getDate()}-${MONTHS[date.getMonth()]}-${date.getFullYear()}`;
  }
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `Hoy · ${hours % 12 || 12}:${minutes} ${hours < 12 ? 'a. m.' : 'p. m.'}`;
}
