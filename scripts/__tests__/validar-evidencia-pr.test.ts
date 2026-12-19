import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos
import { validarEvidenciaPr } from '../validar-evidencia-pr.mjs';

const COMO = '## Cómo se probó\n\n- Pruebas: npm test, 10 pasan.\n';
const EVID_IMG = '## Evidencia\n\n![laptop](https://x.test/a.png?raw=true)\n';
const EVID_SIN = '## Evidencia\n\nSin cambio visible: solo cambia la API.\n';
const RED = '## RED → GREEN\n\nRED: 1 falla. GREEN: 11 pasan.\n';

const validar = (titulo: string, cuerpo: string, autor = 'EliabLM') =>
  validarEvidenciaPr({ titulo, cuerpo, autor }) as {
    ok: boolean;
    faltantes: string[];
    mensaje: string;
  };

describe('validarEvidenciaPr: tipos estrictos', () => {
  it.each(['feat', 'fix', 'hotfix', 'refactor', 'perf'])(
    '%s pasa con las tres secciones e imagen',
    (tipo) => {
      expect(
        validar(`${tipo}(api): algo`, `${COMO}\n${EVID_IMG}\n${RED}`).ok,
      ).toBe(true);
    },
  );

  it('acepta "Sin cambio visible:" en lugar de imagen', () => {
    expect(validar('fix: algo', `${COMO}\n${EVID_SIN}\n${RED}`).ok).toBe(true);
  });

  it('acepta <img> y subsecciones dentro de Evidencia', () => {
    const evid =
      '## Evidencia\n\n### Antes\n\n<img src="https://x.test/a.png">\n';
    expect(validar('feat: algo', `${COMO}\n${evid}\n${RED}`).ok).toBe(true);
  });

  it('acepta encabezados de otro nivel y sin tildes ni mayúsculas', () => {
    const cuerpo =
      '### como se probo\n\nnpm test\n\n# EVIDENCIA\n\nSin cambio visible: nada.\n\n#### red -> green\n\nRED y GREEN\n';
    expect(validar('feat: algo', cuerpo).ok).toBe(true);
  });

  it('feat sin nada lista las tres secciones', () => {
    const r = validar('feat: algo', 'Resumen sin secciones');
    expect(r.ok).toBe(false);
    expect(r.faltantes).toEqual(['Cómo se probó', 'Evidencia', 'RED → GREEN']);
    expect(r.mensaje).toContain('Cómo se probó');
    expect(r.mensaje).toContain('Evidencia');
    expect(r.mensaje).toContain('RED → GREEN');
  });

  it('falla si falta solo RED → GREEN', () => {
    const r = validar('fix: algo', `${COMO}\n${EVID_IMG}`);
    expect(r.ok).toBe(false);
    expect(r.faltantes).toEqual(['RED → GREEN']);
  });

  it('falla si Evidencia no trae imagen ni "Sin cambio visible:"', () => {
    const r = validar(
      'fix: algo',
      `${COMO}\n## Evidencia\n\nTodo bien.\n\n${RED}`,
    );
    expect(r.ok).toBe(false);
    expect(r.faltantes[0]).toContain('Evidencia');
    expect(r.mensaje).toContain('Sin cambio visible:');
  });

  it('falla si "Sin cambio visible:" no trae motivo', () => {
    const r = validar(
      'fix: algo',
      `${COMO}\n## Evidencia\n\nSin cambio visible:\n\n${RED}`,
    );
    expect(r.ok).toBe(false);
  });

  it('falla si una sección está vacía', () => {
    const r = validar('fix: algo', `## Cómo se probó\n\n${EVID_IMG}\n${RED}`);
    expect(r.ok).toBe(false);
    expect(r.faltantes).toEqual(['Cómo se probó']);
  });

  it('no cuenta una imagen dentro de un bloque de código', () => {
    const evid = '## Evidencia\n\n```\n![x](https://x.test/a.png)\n```\n';
    expect(validar('fix: algo', `${COMO}\n${evid}\n${RED}`).ok).toBe(false);
  });

  it('no cuenta encabezados ni imágenes dentro de comentarios HTML', () => {
    const cuerpo = `${COMO}\n<!--\n## Evidencia\n![x](https://x.test/a.png)\n## RED → GREEN\nalgo\n-->\n`;
    const r = validar('feat: algo', cuerpo);
    expect(r.ok).toBe(false);
    expect(r.faltantes).toEqual(['Evidencia', 'RED → GREEN']);
  });

  it('un encabezado dentro de un bloque de código no abre sección', () => {
    const cuerpo = `${COMO}\n\`\`\`\n## Evidencia\n![x](https://x.test/a.png)\n\`\`\`\n${RED}`;
    expect(validar('fix: algo', cuerpo).faltantes).toEqual(['Evidencia']);
  });

  it('una sección termina en el siguiente encabezado de su nivel', () => {
    const cuerpo = `${COMO}\n## Evidencia\n\n## Otra\n\n![x](https://x.test/a.png)\n\n${RED}`;
    expect(validar('fix: algo', cuerpo).ok).toBe(false);
  });

  it('un título sin tipo reconocible se trata como estricto', () => {
    expect(validar('Agregar algo', COMO).ok).toBe(false);
  });

  it('cuerpo nulo o vacío falla sin romper', () => {
    expect(
      validarEvidenciaPr({ titulo: 'feat: x', cuerpo: null, autor: 'a' }).ok,
    ).toBe(false);
    expect(validar('feat: x', '').ok).toBe(false);
  });
});

describe('validarEvidenciaPr: tipos laxos', () => {
  it.each(['chore', 'docs', 'ci', 'test', 'build', 'style', 'revert'])(
    '%s pasa solo con Cómo se probó',
    (tipo) => {
      expect(validar(`${tipo}(x): algo`, COMO).ok).toBe(true);
    },
  );

  it('chore con "!" pasa con Cómo se probó', () => {
    expect(validar('chore!: algo', COMO).ok).toBe(true);
  });

  it('chore sin Cómo se probó falla y solo lista esa', () => {
    const r = validar('chore: algo', `${EVID_IMG}\n${RED}`);
    expect(r.ok).toBe(false);
    expect(r.faltantes).toEqual(['Cómo se probó']);
  });
});

describe('validarEvidenciaPr: Dependabot', () => {
  it('pasa sin revisar el cuerpo', () => {
    expect(validar('chore(deps): bump x', '', 'dependabot[bot]').ok).toBe(true);
    expect(validar('feat: algo', '', 'dependabot[bot]').ok).toBe(true);
  });

  it('otro autor con nombre parecido no queda exento', () => {
    expect(validar('chore: x', '', 'dependabot').ok).toBe(false);
  });
});
