import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  CLIENT_REFUND_WINDOW_MINUTES,
  LEGAL_DOCS,
  NO_SHOW_DEFAULT_ARRIVAL_MINUTES,
  NO_SHOW_MARGIN_MINUTES,
  QUOTE_ARRIVAL_MAX_MINUTES,
  TERMS_VERSION,
} from '@destrabe/shared';

const MARCA =
  'Plantilla genérica; no constituye asesoría legal. Revisar con un abogado antes de uso comercial.';

function doc(slug: keyof typeof LEGAL_DOCS) {
  return readFileSync(
    resolve(__dirname, '../../docs/legal', LEGAL_DOCS[slug].file),
    'utf8',
  );
}

describe('textos legales (REQ-LEG-001, REQ-LEG-002)', () => {
  it('la versión vigente tiene forma de fecha', () => {
    expect(TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it.each(['privacidad', 'terminos'] as const)(
    '%s empieza con la marca de plantilla y lleva la versión',
    (slug) => {
      const text = doc(slug);
      expect(text.split('\n')[0]).toContain(MARCA);
      expect(text).toContain(`Versión ${TERMS_VERSION}`);
      expect(text).not.toContain('[NOMBRE]');
      expect(text).not.toContain('[CORREO]');
    },
  );

  it('el aviso de privacidad nombra al responsable y su correo', () => {
    const text = doc('privacidad');
    expect(text).toContain('Eliab López Murillo');
    expect(text).toContain('eliablopez@hotmail.com');
  });

  it('los términos nombran al responsable de la aplicación', () => {
    expect(doc('terminos')).toContain('Eliab López Murillo');
  });

  it('el aviso de privacidad trae los apartados mínimos', () => {
    const text = doc('privacidad');
    for (const heading of [
      'Responsable',
      'Datos que tratamos',
      'Finalidades',
      'Derechos del titular',
      'Consultas y reclamos',
      'Encargados y transferencias',
      'Conservación',
      'Vigencia',
    ]) {
      expect(text).toMatch(new RegExp(`^## .*${heading}`, 'm'));
    }
    for (const word of [
      'teléfono',
      'ubicación',
      'fotos',
      'vehículo',
      'conocer',
      'actualizar',
      'rectificar',
      'suprimir',
      'revocar',
    ]) {
      expect(text.toLowerCase()).toContain(word);
    }
  });

  it('el aviso dice qué pierden las solicitudes al eliminar la cuenta', () => {
    expect(doc('privacidad')).toContain(
      'de sus solicitudes, las direcciones, la descripción y la foto',
    );
  });

  it('la versión vigente es la del aviso con fotos y vehículo (REQ-LEG-299)', () => {
    expect(TERMS_VERSION).toBe('2026-12-28');
  });

  it.each(['privacidad', 'terminos'] as const)(
    '%s no dice que Destrabe transfiere el pago (REQ-LEG-241)',
    (slug) => {
      const text = doc(slug).toLowerCase();
      expect(text).not.toMatch(/transfier/);
      expect(text).not.toMatch(/retiene/);
    },
  );

  it('los términos explican la reserva, el plazo y el pago directo (REQ-LEG-241, REQ-LEG-242)', () => {
    const text = doc('terminos');
    expect(text).toContain('reserva');
    expect(text).toContain('10 minutos');
    expect(text).toContain('directamente al operador');
    expect(text).toContain('se retira');
  });

  it.each(['privacidad', 'terminos'] as const)(
    '%s dice cuándo se comparten los datos (REQ-LEG-242)',
    (slug) => {
      const text = doc(slug);
      expect(text).toContain('confirma el pago de la reserva');
    },
  );

  it('los términos cubren el servicio por confirmar al eliminar la cuenta (REQ-LEG-244)', () => {
    expect(doc('terminos')).toContain('por confirmar');
  });

  it.each(['privacidad', 'terminos'] as const)(
    '%s sigue marcado como borrador (REQ-LEG-257)',
    (slug) => {
      expect(doc(slug)).toContain('> Borrador para revisión de Eliab.');
    },
  );
});

describe('fotos y vehículo en el aviso de privacidad (REQ-LEG-298)', () => {
  const text = () => doc('privacidad').replace(/\s+/g, ' ');

  it('dice qué ven los operadores cercanos antes del pago', () => {
    expect(text()).toContain(
      'los operadores cercanos que cargan ese tipo de vehículo ven las fotos de la solicitud, el vehículo y los puntos de origen y destino aproximados, a unos 110 metros',
    );
    expect(text()).toContain('No ven direcciones, nombre ni teléfono');
  });

  it('dice el plazo de 90 días y el borrado con la cuenta', () => {
    expect(text()).toContain(
      'se borran 90 días después de que el servicio termina, se cancela o vence, y al eliminar su cuenta',
    );
  });

  it('nombra los puntos de referencia', () => {
    expect(text()).toContain('puntos de referencia');
  });

  it('explica la foto de la grúa', () => {
    expect(text()).toContain('foto de su grúa');
    expect(text()).toContain('cotización o un servicio de ese operador');
  });

  it('menciona el almacenamiento de archivos entre los proveedores', () => {
    const [, section] = doc('privacidad').split(
      /^## \d+\. Encargados y transferencias$/m,
    );
    expect((section ?? '').split(/^## /m)[0]).toContain(
      'almacenamiento de archivos',
    );
  });

  it('sigue de usted', () => {
    expect(text()).not.toMatch(/\b(tu|tus|tienes|puedes|tú)\b/i);
  });
});

describe('cancelaciones y devoluciones en los términos', () => {
  const rules = () => {
    const [, section] = doc('terminos').split(
      /^## \d+\. Cancelaciones y devoluciones$/m,
    );
    return (section ?? '').split(/^## /m)[0];
  };
  const rule = (start: string) =>
    rules()
      .split('\n')
      .find((line) => line.startsWith(`- ${start}`)) ?? '';

  it('devuelven la reserva completa si cancela el operador (REQ-LEG-252)', () => {
    expect(rule('Si cancela el operador')).toContain(
      'se devuelve la reserva completa',
    );
  });

  it('dan al cliente los minutos que aplica el backend (REQ-LEG-252)', () => {
    const line = rule('Si cancela el cliente');
    expect(line).toContain(
      `hasta ${CLIENT_REFUND_WINDOW_MINUTES} minutos después de que se confirma el pago, se devuelve la reserva completa`,
    );
    expect(line).toContain('Si cancela después, la reserva no se devuelve');
  });

  it('marcan la regla de no devolver para el abogado (REQ-LEG-252)', () => {
    expect(rule('Si cancela el cliente')).toMatch(
      /\[Regla de no devolución pendiente de revisión de un abogado[^\]]*\]$/,
    );
  });

  it('dicen desde cuándo se reporta la no llegada (REQ-LEG-253)', () => {
    const line = rule('Si el operador no llega');
    expect(line).toContain(`más ${NO_SHOW_MARGIN_MINUTES} minutos`);
    expect(line).toContain(
      `se cuentan ${NO_SHOW_DEFAULT_ARRIVAL_MINUTES} minutos`,
    );
    expect(line).toContain(`máximo de ${QUOTE_ARRIVAL_MAX_MINUTES}`);
    expect(line).toContain('se devuelve la reserva completa');
  });

  it('devuelven los pagos que no confirman el servicio (REQ-LEG-254)', () => {
    const line = rule('Si un pago');
    for (const word of ['tarde', 'repetido', 'otro valor']) {
      expect(line).toContain(word);
    }
    expect(line).toContain('se devuelve completo');
  });

  it('prometen la devolución en máximo 3 días hábiles (REQ-LEG-255)', () => {
    expect(rule('La devolución')).toContain('máximo 3 días hábiles');
  });

  it.each(['privacidad', 'terminos'] as const)(
    '%s dice que una devolución pendiente impide eliminar la cuenta (REQ-LEG-256)',
    (slug) => {
      expect(doc(slug)).toMatch(
        /No puede (hacerlo|eliminarla) mientras tenga [^.]*una devolución pendiente/,
      );
    },
  );

  it('el aviso nombra los datos de reportes y devoluciones (REQ-LEG-256)', () => {
    const text = doc('privacidad');
    expect(text).toContain('reportes de no llegada');
    expect(text).toContain('devoluciones');
  });
});
