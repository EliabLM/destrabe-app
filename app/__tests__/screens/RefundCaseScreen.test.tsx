import { Linking } from 'react-native';
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import type { AdminRefundCaseItem } from '@destrabe/shared';
import {
  PENDING,
  openAdmin,
  page,
  refundCase,
  useDecember25,
} from '../helpers/adminRefunds';
import { fakeApi, type Reply } from '../helpers/fakeApi';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

const copy = jest.mocked(Clipboard.setStringAsync);
const button = (name: string) => screen.getByRole('button', { name });
const CLOSE = `POST /api/admin/refund-cases/${refundCase().id}/close`;
const CONFIRM = '¿Marcar el caso #7f3k9q como hecho?';

const closed = (extra: Partial<AdminRefundCaseItem> = {}) =>
  refundCase({
    status: 'DONE',
    closedAt: new Date(2026, 11, 25, 17, 0).toISOString(),
    closedBy: { id: 'admin-1', name: null },
    ...extra,
  });

async function openCase(
  item: AdminRefundCaseItem = refundCase(),
  routes: Record<string, Reply> = {},
) {
  const all: Record<string, Reply> = { [PENDING]: page([item]), ...routes };
  const api = fakeApi(all);
  await openAdmin();
  await userEvent.press(await screen.findByText(`Caso #${item.id.slice(-6)}`));
  await screen.findByText('Número del caso');
  return { ...api, routes: all };
}

async function openConfirmation() {
  await userEvent.press(button('Marcar como hecha'));
  await screen.findByText(CONFIRM);
}

const confirm = () =>
  userEvent.press(
    screen.getAllByRole('button', { name: 'Marcar como hecha' }).at(-1)!,
  );

describe('Detalle de una devolución', () => {
  useDecember25();

  beforeEach(() => {
    copy.mockReset().mockResolvedValue(true);
    jest.spyOn(Linking, 'openURL').mockReset().mockResolvedValue(true);
  });

  it('muestra lo que hace falta para devolver', async () => {
    await openCase();

    for (const text of [
      '$12.000',
      'Pago que llegó después del plazo',
      '19 dic 2026 · 10:12 a. m.',
      'Vencía el 23 dic: pasó el plazo',
      refundCase().id,
      '300 555 0177',
      'Ha reportado a operadores 0 veces.',
      'DTB-0412-7F3K9Q',
      'Transacción 15113-1766762000-00001',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.queryByText(/Al operador lo han/)).not.toBeOnTheScreen();
  });

  it('los números se leen letra por letra, para compararlos', async () => {
    await openCase();

    for (const text of [refundCase().id, 'DTB-0412-7F3K9Q']) {
      expect(screen.getByText(text)).toHaveStyle({
        fontVariant: ['no-contextual'],
      });
    }
  });

  it('en un reporte de no llegada cuenta los dos lados', async () => {
    await openCase(
      refundCase({
        reason: 'OPERATOR_NO_SHOW',
        dueDate: '2026-12-30',
        clientReports: 1,
        operatorReports: 3,
      }),
    );

    expect(
      screen.getByText('Ha reportado a operadores 1 vez.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Al operador lo han reportado 3 veces.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Vence el 30 dic')).toBeOnTheScreen();
  });

  it('llama al cliente y avisa si el teléfono no abre', async () => {
    await openCase();

    await userEvent.press(button('Llamar'));
    expect(Linking.openURL).toHaveBeenCalledWith('tel:+573005550177');

    jest.mocked(Linking.openURL).mockRejectedValue(new Error('sin teléfono'));
    await userEvent.press(button('Llamar'));
    expect(
      await screen.findByText(
        'No pudimos abrir el teléfono. Marque el número que aparece arriba.',
      ),
    ).toBeOnTheScreen();
  });

  it('copia la referencia y lo confirma', async () => {
    await openCase();

    await userEvent.press(button('Copiar'));

    expect(copy).toHaveBeenCalledWith('DTB-0412-7F3K9Q');
    expect(await screen.findByText('Referencia copiada.')).toBeOnTheScreen();
  });

  it.each([
    ['responde que no', () => copy.mockResolvedValue(false)],
    ['falla', () => copy.mockRejectedValue(new Error('no'))],
  ])('si el portapapeles %s, lo avisa', async (_, fail) => {
    fail();
    await openCase();

    await userEvent.press(button('Copiar'));

    expect(
      await screen.findByText(
        'No pudimos copiarla. Mantenga presionada la referencia para copiarla.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Referencia copiada.')).not.toBeOnTheScreen();
  });

  it('sin teléfono ni referencia lo dice y no ofrece los botones', async () => {
    await openCase(
      refundCase({ clientPhone: null, reference: null, transactionId: null }),
    );

    expect(screen.getByText('Sin teléfono')).toBeOnTheScreen();
    expect(screen.getByText('Sin referencia')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Llamar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copiar' })).toBeNull();
  });
});

describe('Marcar una devolución como hecha', () => {
  useDecember25();

  it('pide confirmación, advierte sobre la nota y se puede cancelar', async () => {
    const { calls } = await openCase();
    await openConfirmation();

    expect(screen.getByText(/Confirme que ya devolvió/)).toHaveTextContent(
      'Confirme que ya devolvió $12.000 al cliente. Esta acción no se deshace.',
    );
    expect(
      screen.getByText('No escriba números de cuenta ni datos bancarios.'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Nota (opcional)')).toHaveProp(
      'maxLength',
      500,
    );

    await userEvent.press(button('Cancelar'));

    await waitFor(() => expect(screen.queryByText(CONFIRM)).toBeNull());
    expect(calls).toEqual([PENDING]);
  });

  it('envía la nota y muestra el caso como hecho', async () => {
    const { bodies } = await openCase(refundCase(), {
      [CLOSE]: [200, closed({ note: 'Transferido el 25 dic.' })],
    });
    await openConfirmation();
    await userEvent.type(
      screen.getByLabelText('Nota (opcional)'),
      ' Transferido el 25 dic. ',
    );

    await confirm();

    expect(
      await screen.findByText('Devolución marcada como hecha.'),
    ).toBeOnTheScreen();
    expect(bodies.at(-1)).toEqual({ note: 'Transferido el 25 dic.' });
    expect(screen.getByText('25 dic 2026 · 5:00 p. m.')).toBeOnTheScreen();
    expect(screen.getByText('Transferido el 25 dic.')).toBeOnTheScreen();
    expect(screen.queryByText(CONFIRM)).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Marcar como hecha' }),
    ).toBeNull();
    expect(screen.queryByText(/pasó el plazo/)).toBeNull();
  });

  it('sin nota no la envía', async () => {
    const { bodies } = await openCase(refundCase(), {
      [CLOSE]: [200, closed()],
    });
    await openConfirmation();

    await confirm();

    await screen.findByText('Devolución marcada como hecha.');
    expect(bodies.at(-1)).toEqual({});
  });

  it('mientras envía no se puede repetir ni cancelar', async () => {
    const { calls } = await openCase(refundCase(), { [CLOSE]: 'pending' });
    await openConfirmation();

    await confirm();

    expect(button('Marcando…')).toBeDisabled();
    expect(button('Cancelar')).toBeDisabled();
    expect(calls.filter((call) => call === CLOSE)).toHaveLength(1);
  });

  it('si otra persona ya lo cerró, lo dice y muestra su nota', async () => {
    await openCase(refundCase(), {
      [CLOSE]: [
        200,
        closed({ closedBy: { id: 'admin-2', name: null }, note: 'Por Nequi.' }),
      ],
    });
    await openConfirmation();

    await confirm();

    expect(
      await screen.findByText(
        'Otro administrador ya la había marcado como hecha. Su nota no se guardó.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Por Nequi.')).toBeOnTheScreen();
    expect(screen.queryByText('Devolución marcada como hecha.')).toBeNull();
  });

  it('si falla conserva la nota y deja repetir', async () => {
    const { routes } = await openCase(refundCase(), { [CLOSE]: 'offline' });
    await openConfirmation();
    await userEvent.type(screen.getByLabelText('Nota (opcional)'), 'Nequi');

    await confirm();

    expect(
      await screen.findByText(/No pudimos marcarla como hecha/),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(/Revise su internet e inténtelo de nuevo/),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Nota (opcional)')).toHaveDisplayValue(
      'Nequi',
    );

    routes[CLOSE] = [200, closed({ note: 'Nequi' })];
    await confirm();
    expect(
      await screen.findByText('Devolución marcada como hecha.'),
    ).toBeOnTheScreen();
  });
});
