import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import {
  Check,
  CircleAlert,
  CircleX,
  Hourglass,
  Phone,
  Route,
  Truck,
  WifiOff,
} from 'lucide-react-native';
import { NoShowNotice } from '../../components/NoShowNotice';
import { OperatorAmounts } from '../../components/OperatorAmounts';
import { ReserveCountdown } from '../../components/ReserveCountdown';
import { Alert } from '../../components/ui/alert';
import { AlertDialog } from '../../components/ui/alert-dialog';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { Icon } from '../../components/ui/icon';
import { SkeletonCard } from '../../components/ui/skeleton';
import { StatusBadge } from '../../components/ui/status-badge';
import { Text } from '../../components/ui/text';
import {
  checkActive,
  loadActive,
  type Active,
  type Current,
  type Ending,
} from '../../lib/activeService';
import {
  cancelPaidService,
  withdrawFromService,
} from '../../lib/apiOperatorServices';
import { updateServiceStatus } from '../../lib/apiServices';
import { formatDate, formatDistance, formatTime } from '../../lib/format';
import { canCompleteService } from '../../lib/paymentFlow';
import { formatMobile, mobileDigits } from '../../lib/phone';
import { secureStorage } from '../../lib/secureStorage';
import { serviceTypeLabel } from '../../lib/status';
import { vehicleLabel } from '../../lib/vehicle';
import { useCountdown } from '../../lib/useCountdown';
import { usePolling } from '../../lib/usePolling';
import {
  nextStep,
  OFFLINE_MESSAGE,
  toUserMessage,
} from '../../lib/userMessage';
import type { OperatorTabParamList } from '../../navigation/OperatorTabs';
import { useFeature } from '../../stores/featuresStore';

type Nav = BottomTabNavigationProp<OperatorTabParamList, 'Activo'>;

const POLL_MS = 5_000;

const LEFT_BY_OPERATOR = {
  icon: CircleX,
  tone: 'neutral',
  title: 'Canceló el servicio',
  description:
    'Al cliente le devolvemos la reserva. Ya no ve sus datos. Puede cotizar otros servicios.',
} as const;

const ENDINGS = {
  released: {
    icon: Hourglass,
    tone: 'warning',
    title: 'El cliente no pagó a tiempo',
    description:
      'Usted quedó libre. La solicitud volvió a recibir cotizaciones; si quiere, puede cotizarla otra vez.',
  },
  unpaidCancelled: {
    icon: CircleX,
    tone: 'danger',
    title: 'El cliente canceló la solicitud',
    description:
      'Fue antes de pagar la reserva, así que no hay servicio. Usted quedó libre para cotizar otros.',
  },
} as const;

const when = (iso: string) => {
  const today = new Date(iso).toDateString() === new Date().toDateString();
  return today ? `de hoy a las ${formatTime(iso)}` : `del ${formatDate(iso)}`;
};

function endingView(ending: Ending) {
  switch (ending.kind) {
    case 'released':
    case 'unpaidCancelled':
      return ENDINGS[ending.kind];
    case 'operatorCancelled':
      return LEFT_BY_OPERATOR;
    case 'clientCancelled': {
      const { type, createdAt } = ending.service;
      return {
        icon: CircleX,
        tone: 'danger',
        title: 'El cliente canceló: no siga el viaje',
        description: `El servicio de ${serviceTypeLabel(type)} ${createdAt ? `${when(createdAt)} ` : ''}quedó cancelado. Ya no ve los datos del cliente.`,
      } as const;
    }
    default:
      return null;
  }
}

const coordinates = (lat: number, lng: number, decimals: number) =>
  `${lat.toFixed(decimals)}, ${lng.toFixed(decimals)}`;

const routeUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;

const quoted = (text: string | null) => (text ? `«${text}»` : null);

function Row({ label, values }: { label: string; values: (string | null)[] }) {
  return (
    <View className="gap-0.5 border-b border-border py-2.5">
      <Text className="text-caption text-muted-foreground">{label}</Text>
      {values.map((value) => value && <Text key={value}>{value}</Text>)}
    </View>
  );
}

function Countdown({ dueAt }: { dueAt: string }) {
  return (
    <ReserveCountdown
      dueAt={dueAt}
      remaining={useCountdown(dueAt) ?? 0}
      title="El cliente tiene para pagar"
      urgentNote={`Si no paga a las ${formatTime(dueAt)}, usted queda libre.`}
      overNote="Se acabó el plazo. Estamos revisando el pago."
    />
  );
}

function Job({ service }: { service: Active['service'] }) {
  const type = serviceTypeLabel(service.type);
  return (
    <>
      <Row
        label="Vehículo"
        values={[vehicleLabel(service.vehicleType, service.vehicleDescription)]}
      />
      {service.description ? (
        <Row label={type} values={[service.description]} />
      ) : (
        <Row label="Tipo" values={[type]} />
      )}
    </>
  );
}

function SelfUpdating() {
  return (
    <View className="flex-row items-center gap-1.5">
      <ActivityIndicator size="small" className="text-asfalto" />
      <Text className="text-caption text-muted-foreground">
        Se actualiza sola
      </Text>
    </View>
  );
}

function PollFailure({ error }: { error: unknown }) {
  return (
    <Alert variant="danger" icon={WifiOff} title="No pudimos actualizar.">
      {toUserMessage(error) === OFFLINE_MESSAGE
        ? 'Revise su internet. '
        : 'El servidor no respondió. '}
      Lo intentamos otra vez en 5 segundos.
    </Alert>
  );
}

function Waiting({ active, error }: { active: Active; error?: unknown }) {
  const { service, payment, distanceKm } = active;
  const place = coordinates(service.originLat, service.originLng, 3);
  const distance =
    distanceKm === null ? null : formatDistance(distanceKm).replace(/^A/, 'a');
  return (
    <ScrollView contentContainerClassName="gap-2.5 p-4">
      {error ? (
        <PollFailure error={error} />
      ) : (
        <Alert variant="warning" icon={Hourglass} title="Todavía no salga.">
          El cliente aceptó su cotización y está pagando la reserva. Al pagar,
          verá sus datos y la ubicación exacta.
        </Alert>
      )}
      {payment?.dueAt && <Countdown dueAt={payment.dueAt} />}
      <Card className="gap-0">
        <View className="flex-row items-center justify-between gap-2 pb-1.5">
          <StatusBadge status={service.status} />
          <SelfUpdating />
        </View>
        <Job service={service} />
        <Row
          label="Ubicación aproximada"
          values={[distance ? `${place} · ${distance}` : place]}
        />
        {service.destLat != null && service.destLng != null && (
          <Row
            label="Destino aproximado"
            values={[coordinates(service.destLat, service.destLng, 3)]}
          />
        )}
        {payment && (
          <OperatorAmounts
            payment={payment}
            note="La comisión la paga el cliente por la app."
          />
        )}
      </Card>
    </ScrollView>
  );
}

function Confirmed({ active, error }: { active: Active; error?: unknown }) {
  const { service, payment, references } = active;
  const { name, phoneNumber } = service.client;
  const paid = canCompleteService(payment);
  return (
    <ScrollView contentContainerClassName="gap-3 p-4">
      {Boolean(error) && <PollFailure error={error} />}
      {paid && !error && (
        <Alert variant="success" title="Pago confirmado.">
          Ya puede salir.
        </Alert>
      )}
      <Card className="gap-0">
        <View className="flex-row items-center justify-between gap-2 pb-1.5">
          <StatusBadge status={service.status} />
          {payment && !paid ? (
            <StatusBadge status={payment.status} kind="payment" />
          ) : (
            <SelfUpdating />
          )}
        </View>
        <Row label="Cliente" values={[name]} />
        <Row
          label="Teléfono"
          values={[phoneNumber && formatMobile(mobileDigits(phoneNumber))]}
        />
        <Row
          label="Ubicación exacta"
          values={[
            service.originAddress,
            coordinates(service.originLat, service.originLng, 4),
            quoted(references.origin),
          ]}
        />
        {(service.destAddress || service.destLat != null) && (
          <Row
            label="Destino"
            values={[
              service.destAddress,
              service.destLat != null && service.destLng != null
                ? coordinates(service.destLat, service.destLng, 4)
                : null,
              quoted(references.dest),
            ]}
          />
        )}
        <Job service={service} />
        {payment ? (
          <OperatorAmounts payment={payment} />
        ) : (
          <Text className="pt-2.5">Sin pago</Text>
        )}
      </Card>
      <View className="flex-row gap-2">
        <Button
          variant="asfalto"
          className="flex-1"
          disabled={!phoneNumber}
          onPress={() => void Linking.openURL(`tel:${phoneNumber}`)}
        >
          <Icon
            as={Phone}
            className={phoneNumber ? 'text-card' : 'text-disabled-foreground'}
          />
          <Text>Llamar</Text>
        </Button>
        <Button
          variant="outline"
          className="flex-1"
          onPress={() =>
            void Linking.openURL(routeUrl(service.originLat, service.originLng))
          }
        >
          <Icon as={Route} />
          <Text>Cómo llegar</Text>
        </Button>
      </View>
    </ScrollView>
  );
}

export default function ActiveServiceScreen() {
  const nav = useNavigation<Nav>();
  const enabled = useFeature('serviciosOperador');
  const [active, setActive] = useState<Active | null>(null);
  const [ending, setEnding] = useState<Ending | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailure, setLoadFailure] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [completeFailure, setCompleteFailure] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [leave, setLeave] = useState<'idle' | 'asking' | 'sending'>('idle');
  const [leaveFailure, setLeaveFailure] = useState<string | null>(null);
  const [cancel, setCancel] = useState<'idle' | 'asking' | 'sending'>('idle');
  const [cancelFailure, setCancelFailure] = useState<string | null>(null);
  const turn = useRef(0);
  const sending = useRef(false);
  const mayHaveLeft = useRef(false);

  const waiting = active?.service.status === 'AWAITING_PAYMENT';
  const watching =
    active !== null && !loading && loadFailure === null && !completed;
  const isWatching = useRef(watching);
  isWatching.current = watching;

  const show = useCallback((current: Current) => {
    const ended = current !== null && 'kind' in current;
    if (ended && current.kind === 'completed') {
      setCompleted(true);
      return;
    }
    setActive(ended ? null : current);
    setEnding(ended ? current : null);
    if (ended || current?.service.status !== 'AWAITING_PAYMENT') {
      setLeave('idle');
    }
    if (ended) setCancel('idle');
  }, []);

  const fetchActive = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    const mine = ++turn.current;
    setLoading(true);
    setLoadFailure(null);
    setCompleteFailure(null);
    setCancelFailure(null);
    try {
      const loaded = await loadActive();
      if (mine !== turn.current) return;
      show(loaded);
      setLeaveFailure(null);
      mayHaveLeft.current = false;
    } catch (err: unknown) {
      if (mine !== turn.current) return;
      setLoadFailure(toUserMessage(err));
    }
    setLoading(false);
  }, [enabled, show]);

  useFocusEffect(
    useCallback(() => {
      if (!isWatching.current) void fetchActive();
    }, [fetchActive]),
  );

  const goToNearby = () => {
    mayHaveLeft.current = false;
    setLeave('idle');
    setLeaveFailure(null);
    setLoading(true);
    setActive(null);
    nav.navigate('Cercanos', { withdrawn: true });
  };

  const refresh = async () => {
    if (!active) return;
    const mine = ++turn.current;
    try {
      const current = await checkActive(active);
      if (mine !== turn.current) return;
      const released =
        current !== null && 'kind' in current && current.kind === 'released';
      if (released && mayHaveLeft.current) goToNearby();
      else show(current);
    } catch (err: unknown) {
      if (mine === turn.current) throw err;
    }
  };
  const pollFailure = usePolling(
    refresh,
    POLL_MS,
    watching && !completing && leave !== 'sending' && cancel !== 'sending',
  );

  const handleWithdraw = async (id: string) => {
    if (sending.current) return;
    sending.current = true;
    turn.current += 1;
    setLeave('sending');
    setLeaveFailure(null);
    try {
      await withdrawFromService(id);
      goToNearby();
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      const changed = status === 404 || status === 409;
      if (!changed) {
        mayHaveLeft.current = status === undefined || status >= 500;
        setLeaveFailure(nextStep(err));
      }
      setLeave('idle');
    } finally {
      sending.current = false;
    }
  };

  const handleCancel = async (service: Active['service']) => {
    if (sending.current) return;
    sending.current = true;
    turn.current += 1;
    setCancel('sending');
    setCancelFailure(null);
    setCompleteFailure(null);
    try {
      await cancelPaidService(service.id);
      show({ kind: 'operatorCancelled', service });
    } catch (err: unknown) {
      setCancelFailure(nextStep(err));
      setCancel('idle');
    } finally {
      sending.current = false;
    }
  };

  const closeEnding = async (ended: Ending) => {
    if ('service' in ended) {
      await secureStorage
        .setSeenCancellation(ended.service.id)
        .catch(() => undefined);
    }
    nav.navigate('Cercanos');
  };

  const handleComplete = async (id: string) => {
    turn.current += 1;
    setCompleting(true);
    setCompleteFailure(null);
    setCancelFailure(null);
    try {
      await updateServiceStatus(id, 'COMPLETED');
      setCompleted(true);
    } catch (err: unknown) {
      setCompleteFailure(nextStep(err));
    } finally {
      setCompleting(false);
    }
  };

  const content = () => {
    if (!enabled) {
      return (
        <EmptyState
          icon={Truck}
          title="La lista de servicios no está disponible todavía."
        />
      );
    }
    if (loading) {
      return (
        <View className="p-4">
          <SkeletonCard />
        </View>
      );
    }
    if (loadFailure) {
      return (
        <EmptyState
          icon={CircleAlert}
          tone="danger"
          title="No pudimos cargar su servicio"
          description={loadFailure}
          actionLabel="Reintentar"
          onAction={() => void fetchActive()}
        />
      );
    }
    if (ending?.kind === 'reported') {
      return (
        <NoShowNotice
          serviceId={ending.service.id}
          report={ending.report}
          onClose={() => void closeEnding(ending)}
        />
      );
    }
    const view = ending && endingView(ending);
    if (view) {
      return (
        <EmptyState
          {...view}
          actionLabel="Ver servicios cercanos"
          onAction={() => void closeEnding(ending)}
        />
      );
    }
    if (!active) {
      return (
        <EmptyState
          icon={Truck}
          title="No tiene un servicio activo"
          description="Cuando un cliente acepte su cotización, el servicio aparece aquí."
          actionLabel="Ver servicios cercanos"
          onAction={() => nav.navigate('Cercanos')}
        />
      );
    }

    if (waiting) {
      return (
        <>
          <Waiting active={active} error={pollFailure?.error} />
          <View className="gap-2 p-4">
            {leaveFailure && (
              <Alert variant="danger" title="No pudimos confirmar su retiro.">
                {leaveFailure}
              </Alert>
            )}
            <Button
              variant="destructive-outline"
              onPress={() => setLeave('asking')}
            >
              <Text>Retirarme</Text>
            </Button>
          </View>
          <AlertDialog
            visible={leave !== 'idle'}
            title="¿Retirarse de este servicio?"
            description="No tiene costo. El cliente lo verá y su solicitud volverá a recibir cotizaciones. Usted podrá cotizar otros servicios."
            confirmLabel="Sí, retirarme"
            confirmVariant="destructive-outline"
            cancelLabel="Seguir esperando"
            loading={leave === 'sending'}
            onConfirm={() => void handleWithdraw(active.service.id)}
            onCancel={() => setLeave('idle')}
          />
        </>
      );
    }

    const { service, payment } = active;
    const canComplete = canCompleteService(payment);
    const cancelling = cancel === 'sending';
    return (
      <>
        <Confirmed active={active} error={pollFailure?.error} />

        <View className="gap-2 p-4">
          {cancelFailure && (
            <Alert
              variant="danger"
              title="No pudimos confirmar la cancelación."
            >
              {cancelFailure}
            </Alert>
          )}
          {completeFailure && (
            <Alert variant="danger" title="No se completó el servicio.">
              {completeFailure}
            </Alert>
          )}
          <Button
            size="lg"
            loading={completing}
            disabled={!canComplete || cancelling}
            onPress={() => void handleComplete(service.id)}
          >
            <Icon
              as={Check}
              className={
                canComplete && !completing && !cancelling
                  ? 'text-primary-foreground'
                  : 'text-disabled-foreground'
              }
            />
            <Text>Marcar completado</Text>
          </Button>
          {!canComplete && (
            <Text className="text-center text-caption text-muted-foreground">
              Podrá completarlo cuando el pago esté confirmado.
            </Text>
          )}
          {canComplete && (
            <Button
              variant="ghost"
              loading={cancelling}
              disabled={completing}
              onPress={() => setCancel('asking')}
            >
              <Text
                className={
                  cancelling || completing
                    ? undefined
                    : 'text-danger-foreground'
                }
              >
                {cancelling ? 'Cancelando…' : 'No puedo ir: cancelar'}
              </Text>
            </Button>
          )}
        </View>
        <AlertDialog
          visible={cancel === 'asking'}
          title="¿Cancelar el servicio?"
          description="Al cliente le devolvemos la reserva completa y le avisamos para que pida otra grúa. Dejará de ver sus datos."
          confirmLabel="Sí, cancelar"
          confirmVariant="destructive-outline"
          cancelLabel="Seguir con el servicio"
          onConfirm={() => void handleCancel(service)}
          onCancel={() => setCancel('idle')}
        />
      </>
    );
  };

  return (
    <View className="flex-1 bg-background">
      {content()}
      <AlertDialog
        visible={completed}
        title="Servicio completado"
        description="Gracias por su trabajo. El servicio quedó cerrado."
        confirmLabel="Listo"
        onConfirm={() => {
          setCompleted(false);
          void fetchActive();
        }}
      />
    </View>
  );
}
