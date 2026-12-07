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

/** `A 800 m` o `A 1,2 km`. */
export function formatDistance(km: number): string {
  const meters = Math.round(km * 10) * 100;
  if (meters < 100) return 'A menos de 100 m';
  if (meters < 1000) return `A ${meters} m`;
  return `A ${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

/** `Hace 2 min`; pasada una hora, la fecha de `formatDate`. */
export function formatAgo(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'Hace un momento';
  return minutes < 60 ? `Hace ${minutes} min` : formatDate(iso, now);
}
