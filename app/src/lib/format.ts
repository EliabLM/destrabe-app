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

export function formatCop(amount: number): string {
  const rounded = Math.round(Math.abs(amount));
  const digits = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${amount < 0 && rounded > 0 ? '-' : ''}$${digits}`;
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'a. m.' : 'p. m.'}`;
}

export function formatDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  if (date.toDateString() !== now.toDateString()) {
    return `${date.getDate()}-${MONTHS[date.getMonth()]}-${date.getFullYear()}`;
  }
  return `Hoy · ${formatTime(iso)}`;
}

export function formatDistance(km: number): string {
  const meters = Math.round(km * 10) * 100;
  if (meters < 100) return 'A menos de 100 m';
  if (meters < 1000) return `A ${meters} m`;
  return `A ${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

export function formatKm(meters: number): string {
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

export function routeDistanceLabel(service: {
  distanceMeters?: number | null;
  distanceKind?: string | null;
}): string | null {
  if (service.distanceMeters == null) return null;
  const km = formatKm(service.distanceMeters);
  return service.distanceKind === 'ROAD'
    ? `${km} de recogida a destino`
    : `${km} en línea recta`;
}

export function formatAgo(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'Hace un momento';
  return minutes < 60 ? `Hace ${minutes} min` : formatDate(iso, now);
}

const LONG_MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const WEEKDAYS = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

function toLocalDay(value: string): Date {
  return new Date(value.length === 10 ? `${value}T00:00:00` : value);
}

export function formatLongDay(value: string, { weekday = true } = {}): string {
  const date = toLocalDay(value);
  const day = `${date.getDate()} de ${LONG_MONTHS[date.getMonth()]}`;
  return weekday ? `${WEEKDAYS[date.getDay()]} ${day}` : day;
}

export function formatShortDay(value: string, now: Date = new Date()): string {
  const date = toLocalDay(value);
  if (date.toDateString() === now.toDateString()) return 'hoy';
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear()
    ? day
    : `${day} ${date.getFullYear()}`;
}

export function timeArticle(iso: string): 'la' | 'las' {
  return new Date(iso).getHours() % 12 === 1 ? 'la' : 'las';
}

export function formatDayTime(iso: string): string {
  const date = new Date(iso);
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()} · ${formatTime(iso)}`;
}
