import { expect, it, vi } from 'vitest';
import { captured } from './helpers/mockLogger';

vi.mock('../src/lib/logger', async (orig) =>
  (await import('./helpers/mockLogger')).withCapturedLogger(await orig()),
);

import { parseFeatureFlagsConfig } from '../src/lib/featureFlagsConfig';

it('el aviso por defecto de un flag desconocido sale como JSON (#66)', () => {
  expect(parseFeatureFlagsConfig('{"viejo":"all"}')).toEqual({});

  expect(captured.entries()).toEqual([
    expect.objectContaining({
      level: 40,
      module: 'featureFlags',
      msg: expect.stringContaining('"viejo"'),
    }),
  ]);
});
