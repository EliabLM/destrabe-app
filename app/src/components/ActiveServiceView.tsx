import * as React from 'react';
import { ScrollView } from 'react-native';
import {
  CLIENT_REFUND_WINDOW_MINUTES,
  REFUND_DEADLINE_BUSINESS_DAYS,
  type CancellationPreview,
} from '@destrabe/shared';
import {
  cancelPaidService,
  changedRefund,
  getCancellation,
  getNoShow,
  reportNoShow,
} from '../lib/apiRefunds';
import { formatCop, formatTime, timeArticle } from '../lib/format';
import { useCountdown } from '../lib/useCountdown';
import { usePolling } from '../lib/usePolling';
import { toUserMessage } from '../lib/userMessage';
import { cn } from '../lib/utils';
import type { ServiceItem } from '../stores/servicesStore';
import { CancellationTerms } from './CancellationTerms';
import { Footer } from './Footer';
import { OperatorOnTheWay } from './OperatorOnTheWay';
import { ServiceHeading } from './ServiceHeading';
import { Alert } from './ui/alert';
import { AlertDialog } from './ui/alert-dialog';
import { Button } from './ui/button';
import { Strong } from './ui/strong';
import { Text } from './ui/text';

const RETRY_MS = 5_000;

type Busy = 'asking' | 'cancelling' | 'reporting';
type Dialog =
  { kind: 'cancel'; terms: CancellationPreview; changed: boolean } | 'report';

interface ActiveServiceViewProps {
  service: ServiceItem;
  operator: NonNullable<ServiceItem['operator']>;
  payment: NonNullable<ServiceItem['payment']>;
  estimatedMinutes?: number | null;
  onChanged: () => Promise<void>;
  children?: React.ReactNode;
}

export function ActiveServiceView({
  service,
  operator,
  payment,
  estimatedMinutes,
  onChanged,
  children,
}: ActiveServiceViewProps) {
  const { id } = service;
  const [limits, setLimits] = React.useState<{
    refundableUntil: string | null;
    reportableFrom: string;
  } | null>(null);
  const [dialog, setDialog] = React.useState<Dialog | null>(null);
  const [busy, setBusy] = React.useState<Busy | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const sending = React.useRef(false);

  const limitsFailure = usePolling(
    async () => {
      const [{ refundableUntil }, { reportableFrom }] = await Promise.all([
        getCancellation(id),
        getNoShow(id),
      ]);
      setLimits({ refundableUntil, reportableFrom });
    },
    RETRY_MS,
    !limits,
  );
  const refundLeft = useCountdown(limits?.refundableUntil);
  const reportable = useCountdown(limits?.reportableFrom) === 0;
  const reserve = formatCop(payment.commission);

  const run = async (kind: Busy, action: () => Promise<void>) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(kind);
    setDialog(null);
    setError(null);
    try {
      await action();
      if (kind !== 'asking') await onChanged();
    } catch (err: unknown) {
      const terms = changedRefund(err);
      if (terms) {
        setDialog({ kind: 'cancel', terms, changed: true });
      } else {
        await onChanged();
        setError(toUserMessage(err, 'No pudimos cancelar el servicio.'));
      }
    } finally {
      sending.current = false;
      setBusy(null);
    }
  };

  const ask = () =>
    run('asking', async () => {
      const terms = await getCancellation(id);
      setDialog({ kind: 'cancel', terms, changed: false });
    });
  const cancel = (terms: CancellationPreview) =>
    run('cancelling', () => cancelPaidService(id, terms.refund));
  const report = () => run('reporting', () => reportNoShow(id));

  const asked = dialog && dialog !== 'report' ? dialog : null;

  return (
    <>
      <ScrollView contentContainerClassName="gap-3 px-5 py-4">
        <ServiceHeading service={service} />
        {error && <Alert variant="danger">{error}</Alert>}
        <OperatorOnTheWay
          operator={operator}
          payment={payment}
          estimatedMinutes={estimatedMinutes}
        />
        {children}
        <CancellationTerms
          reportableFrom={limits?.reportableFrom ?? null}
          refundLeft={refundLeft}
          reportable={reportable}
          failed={limitsFailure !== null}
        />
      </ScrollView>
      <Footer>
        <Button
          variant="outline"
          disabled={!reportable || busy !== null}
          loading={busy === 'reporting'}
          onPress={() => setDialog('report')}
        >
          <Text>
            {busy === 'reporting' ? 'Reportando…' : 'Reportar que no llegó'}
          </Text>
        </Button>
        <Button
          variant="ghost"
          disabled={busy !== null}
          loading={busy === 'cancelling'}
          className={cn(busy !== null && busy !== 'cancelling' && 'bg-card')}
          onPress={() => void ask()}
        >
          <Text className={cn(busy === null && 'text-danger-foreground')}>
            {busy === 'cancelling' ? 'Cancelando…' : 'Cancelar servicio'}
          </Text>
        </Button>
      </Footer>
      {asked && (
        <CancelDialog
          terms={asked.terms}
          changed={asked.changed}
          reserve={reserve}
          reportable={reportable}
          onConfirm={() => void cancel(asked.terms)}
          onCancel={() => setDialog(null)}
        />
      )}
      <AlertDialog
        visible={dialog === 'report'}
        title="¿El operador no llegó?"
        description={
          <>
            Cancelamos el servicio y le devolvemos la reserva de{' '}
            <Strong>{reserve}</Strong> en máximo {REFUND_DEADLINE_BUSINESS_DAYS}{' '}
            días hábiles. El reporte queda registrado y Destrabe lo revisa.
          </>
        }
        confirmLabel="Sí, reportar y cancelar"
        confirmVariant="destructive-outline"
        cancelLabel="Volver"
        onConfirm={() => void report()}
        onCancel={() => setDialog(null)}
      />
    </>
  );
}

function CancelDialog({
  terms,
  changed,
  reserve,
  reportable,
  onConfirm,
  onCancel,
}: {
  terms: CancellationPreview;
  changed: boolean;
  reserve: string;
  reportable: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (terms.refund === 'FULL') {
    return (
      <AlertDialog
        visible
        title="¿Cancelar el servicio?"
        description={
          <>
            Le devolvemos la reserva de{' '}
            <Strong>{formatCop(terms.refundAmount)}</Strong> en máximo{' '}
            {REFUND_DEADLINE_BUSINESS_DAYS} días hábiles. Destrabe lo llama para
            acordar a dónde enviarla.
          </>
        }
        confirmLabel="Sí, cancelar el servicio"
        confirmVariant="destructive-outline"
        cancelLabel="Volver"
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        {terms.refundableUntil && (
          <Text className="text-neutral-foreground">
            Puede cancelar con devolución hasta{' '}
            {timeArticle(terms.refundableUntil)}{' '}
            <Strong>{formatTime(terms.refundableUntil)}</Strong>
          </Text>
        )}
      </AlertDialog>
    );
  }
  return (
    <AlertDialog
      visible
      title={changed ? 'Cambió la devolución' : '¿Cancelar sin devolución?'}
      description={
        changed ? (
          <>
            Pasaron los {CLIENT_REFUND_WINDOW_MINUTES} minutos mientras
            confirmaba. Ahora, si cancela, <Strong>no hay devolución</Strong> de
            la reserva. ¿Quiere cancelar igual?
          </>
        ) : (
          <>
            Pasaron más de {CLIENT_REFUND_WINDOW_MINUTES} minutos desde el pago,
            así que <Strong>no le devolvemos la reserva de {reserve}</Strong>.{' '}
            {reportable
              ? 'Si el operador no llegó, mejor repórtelo: ahí sí hay devolución.'
              : 'Si el operador no llega, mejor espere a la hora de reporte: ahí sí hay devolución.'}
          </>
        )
      }
      confirmLabel="Cancelar sin devolución"
      confirmVariant="destructive-outline"
      cancelLabel={changed ? 'No cancelar' : 'Seguir con el servicio'}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
