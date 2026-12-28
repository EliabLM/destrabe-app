import { describe, expect, it } from 'vitest';
import {
  COLOMBIA_ONLY_MESSAGE,
  createOperatorProfileSchema,
  createServiceSchema,
  nearbyServicesQuerySchema,
  updateLocationSchema,
} from '../src';

const CARTAGENA = { lat: 10.391, lng: -75.479 };
const SAN_ANDRES = { lat: 12.58, lng: -81.7 };
const SANTIAGO = { lat: -33.44, lng: -70.66 };

const service = (p: { lat: number; lng: number }) => ({
  type: 'BREAKDOWN',
  originLat: p.lat,
  originLng: p.lng,
  destLat: 10.4,
  destLng: -75.5,
  vehicleType: 'CAR',
  vehicleDescription: 'Chevrolet Spark',
});

describe('REQ-CO-001: rectángulo de Colombia', () => {
  it('acepta Cartagena y San Andrés (borde)', () => {
    for (const p of [CARTAGENA, SAN_ANDRES]) {
      expect(createServiceSchema.safeParse(service(p)).success).toBe(true);
    }
  });

  it('acepta las cuatro esquinas del rectángulo', () => {
    for (const [lat, lng] of [
      [-4.3, -82.0],
      [-4.3, -66.8],
      [13.6, -82.0],
      [13.6, -66.8],
    ]) {
      expect(createServiceSchema.safeParse(service({ lat, lng })).success).toBe(
        true,
      );
    }
  });

  it('rechaza un punto apenas fuera de cada lado', () => {
    for (const [lat, lng] of [
      [-4.31, -74],
      [13.61, -74],
      [4, -82.01],
      [4, -66.79],
    ]) {
      expect(createServiceSchema.safeParse(service({ lat, lng })).success).toBe(
        false,
      );
    }
  });

  it('rechaza Santiago de Chile en el origen y en el destino', () => {
    expect(createServiceSchema.safeParse(service(SANTIAGO)).success).toBe(
      false,
    );
    expect(
      createServiceSchema.safeParse({
        ...service(CARTAGENA),
        destLat: SANTIAGO.lat,
        destLng: SANTIAGO.lng,
      }).success,
    ).toBe(false);
  });

  it('/services/nearby rechaza un punto fuera del rectángulo', () => {
    expect(
      nearbyServicesQuerySchema.safeParse({
        lat: String(CARTAGENA.lat),
        lng: String(CARTAGENA.lng),
      }).success,
    ).toBe(true);
    expect(
      nearbyServicesQuerySchema.safeParse({
        lat: String(SANTIAGO.lat),
        lng: String(SANTIAGO.lng),
      }).success,
    ).toBe(false);
  });

  it('la ubicación del operador y su perfil rechazan puntos fuera', () => {
    expect(
      updateLocationSchema.safeParse({
        lastLatitude: SAN_ANDRES.lat,
        lastLongitude: SAN_ANDRES.lng,
      }).success,
    ).toBe(true);
    expect(
      updateLocationSchema.safeParse({
        lastLatitude: SANTIAGO.lat,
        lastLongitude: SANTIAGO.lng,
      }).success,
    ).toBe(false);
    const profile = {
      truckType: 'grúa',
      licensePlate: 'ABC123',
      vehicleTypes: ['CAR'],
    };
    expect(
      createOperatorProfileSchema.safeParse({
        ...profile,
        lastLatitude: SANTIAGO.lat,
        lastLongitude: SANTIAGO.lng,
      }).success,
    ).toBe(false);
  });
});

describe('REQ-CO-002: mensaje en español', () => {
  it('el issue del campo fuera de Colombia lleva el mensaje', () => {
    expect(COLOMBIA_ONLY_MESSAGE).toBe(
      'Por ahora Destrabe solo funciona en Colombia',
    );
    const res = createServiceSchema.safeParse(service(SANTIAGO));
    expect(res.success).toBe(false);
    const messages = res.error!.issues.map((i) => i.message);
    expect(messages).toEqual([COLOMBIA_ONLY_MESSAGE]);
  });
});
