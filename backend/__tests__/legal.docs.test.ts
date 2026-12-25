import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { TERMS_VERSION, LEGAL_DOCS } from '@destrabe/shared';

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

  it('la versión vigente es la del modelo con reserva (REQ-LEG-243)', () => {
    expect(TERMS_VERSION).toBe('2026-12-25');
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
});
