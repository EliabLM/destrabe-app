import React from 'react';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import { syncServerClock } from '../../src/lib/serverClock';
import { ClientStack } from '../../src/navigation/ClientStack';
import { authStore } from '../../src/stores/authStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';
import {
  MINUTE,
  T0,
  iso,
  paidQuotes,
  paidService,
  refundCase,
} from '../helpers/paidService';

const SERVICE = 'GET /services/s1';
const TERMS = 'GET /services/s1/cancellation';
const NO_SHOW = 'GET /services/s1/no-show';
const CANCEL = 'POST /services/s1/cancel';
const REPORT = 'POST /services/s1/no-show';

const UNTIL = iso(T0 + 5 * MINUTE);
const REPORTABLE = iso(T0 + 40 * MINUTE);
const FULL = { refund: 'FULL', refundAmount: 9500, refundableUntil: UNTIL };
const NONE = { refund: 'NONE', refundAmount: 0, refundableUntil: UNTIL };

const api = (routes: Record<string, Reply> = {}) =>
  fakeApi({
    [SERVICE]: [200, paidService()],
    'GET /services/s1/quotes': [200, paidQuotes],
    [TERMS]: [200, FULL],
    [NO_SHOW]: [200, { reportableFrom: REPORTABLE }],
    ...routes,
  });

const cancelledBy = (who: string, extra: object = {}): Reply => [
  200,
  paidService({ status: 'CANCELLED', cancelledBy: who, ...extra }),
];

const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) =>
  userEvent
    .setup({ advanceTimers: jest.advanceTimersByTime })
    .press(button(name));
const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

async function openAt(now: number) {
  jest.setSystemTime(now);
  syncServerClock(new Date(now).toUTCString());
  await render(
    <NavigationContainer
      initialState={{
        routes: [
          { name: 'ServicesList' },
          { name: 'ServiceDetail', params: { serviceId: 's1' } },
        ],
      }}
    >
      <ClientStack />
    </NavigationContainer>,
  );
}

async function openPaid(now: number) {
  await openAt(now);
  await screen.findByText('Jorge Restrepo');
  await screen.findByText(/reportar que no llegó/);
}

beforeEach(() => {
  jest.useFakeTimers();
  authStore.setState({
    token: 'token-1',
    user: { id: 'u1', phone: '+573001112233', role: UserRole.CLIENT },
    hydrated: true,
  });
});
afterEach(() => {
  jest.useRealTimers();
});

describe('Servicio pagado · si necesita cancelar', () => {
  it('dice cuánto queda con devolución y desde qué hora reportar', async () => {
    api();
    await openPaid(T0 + 80_000);

    expect(
      screen.getByText('Cancelar con devolución: quedan 3:40'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Podrá reportar que no llegó desde las 4:38 p. m.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Si el operador cancela, le devolvemos la reserva completa.',
      ),
    ).toBeOnTheScreen();
    expect(button('Reportar que no llegó')).toBeDisabled();
    expect(button('Cancelar servicio')).toBeEnabled();
  });

  it('la cuenta baja y a los 5 minutos dice que no hay devolución', async () => {
    api();
    await openPaid(T0 + 4 * MINUTE);
    expect(screen.getByText(/quedan 1:00/)).toBeOnTheScreen();

    await wait(MINUTE);

    expect(
      screen.getByText(
        'Ya pasaron 5 minutos desde el pago: si cancela, no hay devolución.',
      ),
    ).toBeOnTheScreen();
  });

  it('a la hora indicada se habilita el reporte', async () => {
    api();
    await openPaid(T0 + 40 * MINUTE - 1000);
    expect(button('Reportar que no llegó')).toBeDisabled();

    await wait(1000);

    expect(button('Reportar que no llegó')).toBeEnabled();
    expect(
      screen.getByText(
        'Desde las 4:38 p. m. puede reportar que no llegó, con devolución completa.',
      ),
    ).toBeOnTheScreen();
  });

  it('si no se pudo consultar lo dice y lo intenta otra vez', async () => {
    api({ [TERMS]: 'offline' });
    await openAt(T0 + 80_000);
    expect(
      await screen.findByText(/No pudimos consultar los plazos/),
    ).toBeOnTheScreen();
    expect(button('Reportar que no llegó')).toBeDisabled();
    api();

    await wait(5_000);

    expect(await screen.findByText(/Cancelar con devolución/)).toBeTruthy();
    expect(
      screen.queryByText(/No pudimos consultar los plazos/),
    ).not.toBeOnTheScreen();
  });
});

describe('Servicio pagado · cancelar', () => {
  it('con devolución dice el valor, el plazo y hasta qué hora', async () => {
    const { calls } = api();
    await openPaid(T0 + MINUTE);

    await press('Cancelar servicio');

    expect(await screen.findByText('¿Cancelar el servicio?')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Le devolvemos la reserva de $9.500 en máximo 3 días hábiles. Destrabe lo llama para acordar a dónde enviarla.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Puede cancelar con devolución hasta las 4:03 p. m.'),
    ).toBeOnTheScreen();
    await press('Volver');
    expect(screen.queryByText('¿Cancelar el servicio?')).toBeNull();
    expect(calls).not.toContain(CANCEL);
  });

  it('sin devolución lo dice antes de confirmar', async () => {
    api({ [TERMS]: [200, NONE] });
    await openPaid(T0 + 10 * MINUTE);

    await press('Cancelar servicio');

    expect(
      await screen.findByText('¿Cancelar sin devolución?'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Pasaron más de 5 minutos desde el pago, así que no le devolvemos la reserva de $9.500. Si el operador no llega, mejor espere a la hora de reporte: ahí sí hay devolución.',
      ),
    ).toBeOnTheScreen();
    expect(button('Seguir con el servicio')).toBeOnTheScreen();
  });

  it('sin devolución, si ya puede reportar, se lo recuerda', async () => {
    api({ [TERMS]: [200, NONE] });
    await openPaid(T0 + 41 * MINUTE);

    await press('Cancelar servicio');

    expect(
      await screen.findByText(
        /Si el operador no llegó, mejor repórtelo: ahí sí hay devolución\./,
      ),
    ).toBeOnTheScreen();
  });

  it('al confirmar envía lo que vio y muestra la devolución', async () => {
    api();
    await openPaid(T0 + MINUTE);
    await press('Cancelar servicio');
    await screen.findByText('¿Cancelar el servicio?');
    const { calls, bodies } = api({
      [CANCEL]: [200, {}],
      [SERVICE]: cancelledBy('CLIENT', {
        refundCases: [refundCase({ reason: 'CLIENT_CANCELLED' })],
      }),
    });

    await press('Sí, cancelar el servicio');

    expect(
      await screen.findByText(
        'Canceló el servicio. El operador ya no va en camino.',
      ),
    ).toBeOnTheScreen();
    expect(bodies[calls.indexOf(CANCEL)]).toEqual({ expectedRefund: 'FULL' });
  });

  it('mientras cancela no deja repetir ni reportar', async () => {
    const { calls } = api({ [CANCEL]: 'pending' });
    await openPaid(T0 + 41 * MINUTE);
    await press('Cancelar servicio');
    await screen.findByText('¿Cancelar el servicio?');

    await press('Sí, cancelar el servicio');

    expect(button('Cancelando…')).toBeBusy();
    expect(button('Reportar que no llegó')).toBeDisabled();
    await press('Cancelando…');
    expect(calls.filter((call) => call === CANCEL)).toHaveLength(1);
  });

  it('si la regla cambió, avisa y vuelve a preguntar', async () => {
    api({ [CANCEL]: [409, { code: 'REFUND_CHANGED', ...NONE }] });
    await openPaid(T0 + 4 * MINUTE + 50_000);
    await press('Cancelar servicio');
    await screen.findByText('¿Cancelar el servicio?');

    await press('Sí, cancelar el servicio');

    expect(await screen.findByText('Cambió la devolución')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Pasaron los 5 minutos mientras confirmaba. Ahora, si cancela, no hay devolución de la reserva. ¿Quiere cancelar igual?',
      ),
    ).toBeOnTheScreen();
    expect(button('No cancelar')).toBeOnTheScreen();
    const { calls, bodies } = api({
      [CANCEL]: [200, {}],
      [SERVICE]: cancelledBy('CLIENT'),
    });

    await press('Cancelar sin devolución');

    expect(await screen.findByText(/No hubo devolución/)).toBeOnTheScreen();
    expect(bodies[calls.indexOf(CANCEL)]).toEqual({ expectedRefund: 'NONE' });
  });

  it('si falla lo dice y deja reintentar', async () => {
    api({ [CANCEL]: [500, {}] });
    await openPaid(T0 + MINUTE);
    await press('Cancelar servicio');
    await screen.findByText('¿Cancelar el servicio?');

    await press('Sí, cancelar el servicio');

    expect(
      await screen.findByText('El servidor no respondió. Inténtelo más tarde.'),
    ).toBeOnTheScreen();
    expect(button('Cancelar servicio')).toBeEnabled();
  });

  it('si se perdió la respuesta pero sí se canceló, no muestra el fallo', async () => {
    api();
    await openPaid(T0 + MINUTE);
    await press('Cancelar servicio');
    await screen.findByText('¿Cancelar el servicio?');
    api({
      [CANCEL]: 'offline',
      [SERVICE]: cancelledBy('CLIENT', {
        refundCases: [refundCase({ reason: 'CLIENT_CANCELLED' })],
      }),
    });

    await press('Sí, cancelar el servicio');

    expect(await screen.findByText(/Canceló el servicio\./)).toBeOnTheScreen();
    expect(screen.queryByText(/Sin conexión/)).not.toBeOnTheScreen();
  });

  it('si no puede consultar la regla, no pregunta y lo dice', async () => {
    api();
    await openPaid(T0 + MINUTE);
    api({ [TERMS]: 'offline' });

    await press('Cancelar servicio');

    expect(await screen.findByText(/Sin conexión/)).toBeOnTheScreen();
    expect(screen.queryByText('¿Cancelar el servicio?')).toBeNull();
    expect(button('Cancelar servicio')).toBeEnabled();
  });
});

describe('Servicio pagado · reportar que no llegó', () => {
  const ask = async () => {
    await openPaid(T0 + 41 * MINUTE);
    await press('Reportar que no llegó');
    await screen.findByText('¿El operador no llegó?');
  };

  it('pregunta antes y «Volver» no envía nada', async () => {
    const { calls } = api();
    await ask();

    expect(
      screen.getByText(
        'Cancelamos el servicio y le devolvemos la reserva de $9.500 en máximo 3 días hábiles. El reporte queda registrado y Destrabe lo revisa.',
      ),
    ).toBeOnTheScreen();
    await press('Volver');

    expect(screen.queryByText('¿El operador no llegó?')).toBeNull();
    expect(calls).not.toContain(REPORT);
  });

  it('al confirmar muestra el reporte y la devolución', async () => {
    api();
    await ask();
    api({
      [REPORT]: [200, {}],
      [SERVICE]: cancelledBy('CLIENT', {
        noShowReport: { createdAt: iso(T0 + 41 * MINUTE) },
        refundCases: [refundCase({ reason: 'OPERATOR_NO_SHOW' })],
      }),
    });

    await press('Sí, reportar y cancelar');

    expect(
      await screen.findByText(
        'Reporte recibido. Cancelamos el servicio y Destrabe revisa lo que pasó.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('El operador no llegó')).toBeOnTheScreen();
  });

  it('mientras reporta no deja cancelar', async () => {
    api({ [REPORT]: 'pending' });
    await ask();

    await press('Sí, reportar y cancelar');

    expect(button('Reportando…')).toBeBusy();
    expect(button('Cancelar servicio')).toBeDisabled();
  });

  it('si el backend dice que es temprano, lo explica', async () => {
    api({
      [REPORT]: [409, { code: 'REPORT_TOO_EARLY', reportableFrom: REPORTABLE }],
    });
    await ask();

    await press('Sí, reportar y cancelar');

    expect(
      await screen.findByText(/Todavía no puede reportar al operador\./),
    ).toBeOnTheScreen();
  });

  it('si el backend dice que ya no está activo, lo explica', async () => {
    api({ [REPORT]: [409, { code: 'NOT_REPORTABLE' }] });
    await ask();

    await press('Sí, reportar y cancelar');

    expect(
      await screen.findByText(
        'Ya no puede reportar al operador: el servicio no está activo.',
      ),
    ).toBeOnTheScreen();
  });
});

describe('Servicio cancelado después de pagar', () => {
  const show = async (who: string, extra: object = {}) => {
    api({ [SERVICE]: cancelledBy(who, extra) });
    await openAt(T0 + 60 * MINUTE);
    await screen.findByText('Cancelado');
  };

  it('el operador cancela con el detalle abierto: se ve solo', async () => {
    api();
    await openPaid(T0 + MINUTE);
    api({
      [SERVICE]: cancelledBy('OPERATOR', { refundCases: [refundCase()] }),
    });

    await wait(5_000);

    expect(
      await screen.findByText(
        'El operador canceló el servicio. No va a llegar. Puede pedir otra grúa ahora.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Jorge Restrepo')).not.toBeOnTheScreen();
  });

  it('muestra valor, estado, motivo y fecha máxima', async () => {
    await show('OPERATOR', { refundCases: [refundCase()] });

    for (const text of [
      'Avería · Hoy 3:42 p. m.',
      'Devolución de la reserva',
      '$9.500',
      'Devolución pendiente',
      'El operador canceló',
      'A más tardar el miércoles 30 de diciembre (3 días hábiles). Destrabe lo llama para acordar a dónde enviarla.',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.queryByText(/cotizaci/i)).not.toBeOnTheScreen();
  });

  it('«Pedir otra grúa» abre una solicitud nueva', async () => {
    await show('OPERATOR', { refundCases: [refundCase()] });

    await press('Pedir otra grúa');

    expect(await screen.findByText('Tipo de servicio')).toBeOnTheScreen();
  });

  it('sin devolución dice por qué', async () => {
    await show('CLIENT');

    expect(
      screen.getByText(
        'Canceló el servicio. No hubo devolución porque pasaron más de 5 minutos desde el pago.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Devolución de la reserva')).toBeNull();
    expect(button('Pedir otra grúa')).toBeOnTheScreen();
  });

  it('con la devolución hecha dice cuándo', async () => {
    await show('OPERATOR', {
      refundCases: [
        refundCase({
          status: 'DONE',
          closedAt: new Date(2026, 11, 29, 10).toISOString(),
        }),
      ],
    });

    expect(
      screen.getByText('El operador canceló el servicio.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Devuelta')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Devuelta el 29 de diciembre. Si no la ve, revise su cuenta o billetera.',
      ),
    ).toBeOnTheScreen();
  });

  it('un pago doble se muestra aparte y no cuenta como la reserva devuelta', async () => {
    await show('CLIENT', {
      refund: { amount: 9500, late: false },
      refundCases: [refundCase({ reason: 'DUPLICATE' })],
    });

    expect(screen.getByText(/No hubo devolución/)).toBeOnTheScreen();
    expect(screen.getByText('Devolución de un pago')).toBeOnTheScreen();
    expect(screen.getByText('Pago hecho dos veces')).toBeOnTheScreen();
  });
});

describe('Pago por devolver en otros estados', () => {
  it('con el servicio pagado, un pago doble también se ve', async () => {
    api({
      [SERVICE]: [
        200,
        paidService({ refundCases: [refundCase({ reason: 'DUPLICATE' })] }),
      ],
    });
    await openPaid(T0 + MINUTE);

    expect(screen.getByText('Pago hecho dos veces')).toBeOnTheScreen();
    expect(screen.getByText('Devolución pendiente')).toBeOnTheScreen();
  });

  it('en una solicitud abierta otra vez, un pago tardío trae su plazo', async () => {
    api({
      [SERVICE]: [
        200,
        paidService({
          status: 'QUOTED',
          acceptedQuoteId: null,
          operator: null,
          refund: { amount: 9500, late: true },
          refundCases: [refundCase({ reason: 'LATE' })],
        }),
      ],
    });
    await openAt(T0 + MINUTE);

    expect(
      await screen.findByText('Pago que llegó después del plazo'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(/A más tardar el miércoles 30 de diciembre/),
    ).toBeOnTheScreen();
  });
});
