/**
 * Texto del número de cotizaciones de un servicio cercano.
 * Devuelve `null` si el backend no envió un entero ≥ 0 (versión anterior).
 */
export function quoteCountLabel(count: unknown): string | null {
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) {
    return null;
  }
  if (count === 0) return 'Sin cotizaciones';
  return count === 1 ? '1 cotización' : `${count} cotizaciones`;
}
