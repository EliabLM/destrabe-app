// Reconoce el trato de tú y las palabras que el Design reemplazó (#139).

/** Una palabra entera, contando tildes y eñes como letras. */
const word = (alternatives: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])`,
    'giu',
  );

const PATTERNS = [
  // Pronombres y posesivos.
  word('tú|tu|tus|te|ti|contigo|tuy[oa]s?'),
  // Verbos en segunda persona.
  word(
    'eres|estás|estés|tienes|tengas|puedes|puedas|debes|quieres|necesitas|' +
      'vas|das|diste|usas|uses|buscas|aceptas|adjuntas|marcas|haces|' +
      'ves|sabes|recibes|pagas|eliges|escribes|' +
      // "Has pedido" (y no el "has" de los mensajes técnicos en inglés).
      'has(?= \\p{L}+[ai]do)',
  ),
  // Imperativos con pronombre.
  word(
    '(?:inténta|revísa|termína|cancéla|confírma|elimína|escríbe|márca|' +
      'sígue|envía|píde)(?:lo|la|los|las|nos)',
  ),
  // Imperativos al empezar una frase: a mitad de frase son tercera persona.
  new RegExp(
    '(?:^|[.!?¿¡:]\\s*|^[-*] )(?:ingresa|escribe|revisa|espera|intenta|inicia|' +
      'completa|elige|selecciona|toca|mueve|marca|pide|usa|abre|cambia|' +
      'configura|verifica|confirma)(?![\\p{L}])',
    'giu',
  ),
  // Vocabulario reemplazado. `TRANSFER` en mayúsculas es el tipo interno.
  new RegExp('(?<![\\p{L}\\p{N}_])[Tt]ransfers?(?![\\p{L}\\p{N}_])', 'gu'),
  word('patentes?|ofertas?'),
];

/** Lo que sobra en `text`; vacío si está bien. */
export function problems(text: string): string[] {
  return PATTERNS.flatMap((pattern) => text.match(pattern) ?? []);
}
