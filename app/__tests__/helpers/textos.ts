const word = (alternatives: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])`,
    'giu',
  );

const PATTERNS = [
  word('tú|tu|tus|te|ti|contigo|tuy[oa]s?'),
  word(
    'eres|estás|estés|tienes|tengas|puedes|puedas|debes|quieres|necesitas|' +
      'vas|das|diste|usas|uses|buscas|aceptas|adjuntas|marcas|haces|' +
      'ves|sabes|recibes|pagas|eliges|escribes|' +
      'has(?= \\p{L}+[ai]do)',
  ),
  word(
    '(?:inténta|revísa|termína|cancéla|confírma|elimína|escríbe|márca|' +
      'sígue|envía|píde)(?:lo|la|los|las|nos)',
  ),
  new RegExp(
    '(?:^|[.!?¿¡:]\\s*|^[-*] )(?:ingresa|escribe|revisa|espera|intenta|inicia|' +
      'completa|elige|selecciona|toca|mueve|marca|pide|usa|abre|cambia|' +
      'configura|verifica|confirma)(?![\\p{L}])',
    'giu',
  ),
  new RegExp('(?<![\\p{L}\\p{N}_])[Tt]ransfers?(?![\\p{L}\\p{N}_])', 'gu'),
  word('patentes?|ofertas?'),
];

export function problems(text: string): string[] {
  return PATTERNS.flatMap((pattern) => text.match(pattern) ?? []);
}
