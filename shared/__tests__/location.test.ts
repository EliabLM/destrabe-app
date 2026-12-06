import { describe, expect, it } from 'vitest';
import { DEFAULT_CENTER, parseDefaultCenter } from '../src/location';

describe('DEFAULT_CENTER', () => {
  it('es Cartagena', () => {
    expect(DEFAULT_CENTER).toEqual({ latitude: 10.391, longitude: -75.479 });
  });
});

describe('parseDefaultCenter', () => {
  it('lee "lat,lng"', () => {
    expect(parseDefaultCenter('6.2442,-75.5812')).toEqual({
      latitude: 6.2442,
      longitude: -75.5812,
    });
  });

  it('acepta espacios alrededor de la coma', () => {
    expect(parseDefaultCenter(' 6.2442 , -75.5812 ')).toEqual({
      latitude: 6.2442,
      longitude: -75.5812,
    });
  });

  it.each([undefined, '', 'abc', '10.3', '1,2,3', '200,0', '0,-181', 'NaN,1'])(
    'devuelve Cartagena con %j',
    (raw) => {
      expect(parseDefaultCenter(raw)).toEqual(DEFAULT_CENTER);
    },
  );
});
