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

export function formatAgo(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'Hace un momento';
  return minutes < 60 ? `Hace ${minutes} min` : formatDate(iso, now);
}
