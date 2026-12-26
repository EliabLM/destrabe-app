export interface ListCursor {
  createdAt: Date;
  id: string;
}

export function encodeListCursor({ createdAt, id }: ListCursor): string {
  return Buffer.from(JSON.stringify([createdAt.toISOString(), id])).toString(
    'base64url',
  );
}

export function decodeListCursor(value: string): ListCursor | null {
  try {
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) return null;
    const tuple: unknown = JSON.parse(decoded.toString('utf8'));
    if (
      !Array.isArray(tuple) ||
      tuple.length !== 2 ||
      typeof tuple[0] !== 'string' ||
      typeof tuple[1] !== 'string' ||
      tuple[1].length < 1 ||
      tuple[1].length > 128
    )
      return null;
    const date = new Date(tuple[0]);
    if (Number.isNaN(date.getTime()) || date.toISOString() !== tuple[0])
      return null;
    return { createdAt: date, id: tuple[1] };
  } catch {
    return null;
  }
}

export function afterCursor(
  { createdAt, id }: ListCursor,
  direction: 'asc' | 'desc' = 'desc',
) {
  const next = direction === 'asc' ? 'gt' : 'lt';
  return {
    OR: [
      { createdAt: { [next]: createdAt } },
      { createdAt, id: { [next]: id } },
    ],
  };
}
