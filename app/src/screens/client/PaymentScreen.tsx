import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import * as WebBrowser from 'expo-web-browser';
import {
  CircleAlert,
  CircleX,
  ExternalLink,
  Hourglass,
  Lock,
  Truck,
  WifiOff,
} from 'lucide-react-native';
import { AmountRow } from '../../components/AmountRow';
import { Footer } from '../../components/Footer';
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
  initPayment,
  retryPayment,
  simulatePayment,
  type SimulatedResult,
} from '../../lib/apiPayments';
import { getService, updateServiceStatus } from '../../lib/apiServices';
import { formatCop } from '../../lib/format';
import { serviceTypeLabel } from '../../lib/status';
import { useCountdown } from '../../lib/useCountdown';
import { usePolling } from '../../lib/usePolling';
import {
  OFFLINE_MESSAGE,
  nextStep,
  toUserMessage,
} from '../../lib/userMessage';
import { useFeature } from '../../stores/featuresStore';
import type { ServiceItem } from '../../stores/servicesStore';
import type { ClientStackParamList } from '../../navigation/ClientStack';

type Nav = NativeStackNavigationProp<ClientStackParamList, 'Payment'>;
type Route = RouteProp<ClientStackParamList, 'Payment'>;

type Step = 'idle' | 'opening' | 'simulating' | 'retrying';

interface Problem {
  title?: string;
  text: string;
}

const POLL_MS = 3000;
const LATE_PAYMENT = 'Si alcanzó a pagar, ese pago queda para devolución.';

const isConflict = (err: unknown) =>
  (err as { response?: { status?: number } }).response?.status === 409;

export default function PaymentScreen() {
  const nav = useNavigation<Nav>();
  const { serviceId } = useRoute<Route>().params;

  const [service, setService] = useState<ServiceItem | null>(null);
  const [truckType, setTruckType] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('idle');
  const [opened, setOpened] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [cancel, setCancel] = useState<'idle' | 'asking' | 'sending'>('idle');
  const demo = useFeature('pagoSimulado');
  const mounted = useRef(true);
  const sent = useRef(0);
  const applied = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    const order = ++sent.current;
    try {
      const fresh = await getService(serviceId);
      if (order < applied.current) return;
      applied.current = order;
      setService(fresh);
      setLoadError(null);
      if (fresh.operator) setTruckType(fresh.operator.truckType);
      if (
        fresh.status === 'AWAITING_PAYMENT' &&
        fresh.payment?.status === 'FAILED'
      ) {
        setOpened(false);
      }
    } catch (err: unknown) {
      if (order >= applied.current) setLoadError(toUserMessage(err));
    }
  }, [serviceId]);

  const offline = loadError === OFFLINE_MESSAGE;
  const awaiting = service?.status === 'AWAITING_PAYMENT';
  usePolling(load, POLL_MS, service ? awaiting : !loadError || offline);

  const payment = service?.payment;
  const paid = payment?.status === 'CONFIRMED';
  useEffect(() => {
    if (paid) nav.popTo('ServiceDetail', { serviceId });
  }, [paid, nav, serviceId]);

  const remaining = useCountdown(payment?.dueAt) ?? 0;

  const applyPaymentStatus = (status: string) => {
    applied.current = ++sent.current;
    setService((current) =>
      current?.payment
        ? { ...current, payment: { ...current.payment, status } }
        : current,
    );
  };

  const backToService = () => nav.popTo('ServiceDetail', { serviceId });

  if (!service) {
    return (
      <Screen>
        {!loadError ? (
          <Loading />
        ) : (
          <EmptyState
            icon={offline ? WifiOff : CircleAlert}
            tone="danger"
            title={offline ? 'Sin conexión' : 'No pudimos cargar el pago'}
            description={
              offline ? 'Revise su internet e inténtelo de nuevo.' : loadError
            }
            actionLabel="Reintentar"
            onAction={() => {
              setLoadError(null);
              void load();
            }}
          />
        )}
      </Screen>
    );
  }

  if (!payment) {
    return (
      <Screen>
        <EmptyState
          icon={CircleAlert}
          title="Este servicio no tiene un pago"
          actionLabel="Volver al servicio"
          onAction={backToService}
        />
      </Screen>
    );
  }

  if (paid) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  const heading = (
    <View className="flex-row items-center gap-3">
      <Text role="heading" className="flex-1 font-heading-semibold text-h3">
        {[serviceTypeLabel(service.type), truckType]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <StatusBadge status={service.status} />
    </View>
  );

  if (service.status === 'PENDING' || service.status === 'QUOTED') {
    const expired = remaining === 0;
    return (
      <Screen>
        <View className="flex-1 p-4">
          {heading}
          {expired ? (
            <EmptyState
              icon={Hourglass}
              tone="warning"
              title="Se venció el plazo para pagar"
              description={
                opened
                  ? `El operador quedó libre y su solicitud volvió a recibir cotizaciones. ${LATE_PAYMENT}`
                  : 'No se le cobró nada. El operador quedó libre y su solicitud volvió a recibir cotizaciones: no tiene que pedir otra.'
              }
            />
          ) : (
            <EmptyState
              icon={Truck}
              tone="info"
              title="El operador se retiró"
              description={
                opened
                  ? `Su solicitud volvió a recibir cotizaciones y puede aceptar otra. ${LATE_PAYMENT}`
                  : 'No se le cobró nada. Su solicitud volvió a recibir cotizaciones y puede aceptar otra.'
              }
            />
          )}
        </View>
        <Footer>
          <Button size="lg" onPress={backToService}>
            <Text>Ver cotizaciones</Text>
          </Button>
        </Footer>
      </Screen>
    );
  }

  if (!awaiting) {
    const cancelled = service.status === 'CANCELLED';
    return (
      <Screen>
        <EmptyState
          icon={cancelled ? CircleX : CircleAlert}
          title={
            cancelled
              ? 'Este servicio fue cancelado'
              : 'Este servicio ya no espera un pago'
          }
          description={cancelled ? 'No hay nada que pagar.' : undefined}
        />
        <Footer>
          <Button size="lg" onPress={backToService}>
            <Text>Volver al servicio</Text>
          </Button>
        </Footer>
      </Screen>
    );
  }

  const rejected = payment.status === 'FAILED';
  const reserve = formatCop(payment.commission);
  const busy = step !== 'idle';
  const timeUp = remaining === 0;
  const verifying = opened && !rejected;

  const openWompi = async () => {
    setStep('opening');
    setProblem(null);
    try {
      if (rejected) applyPaymentStatus((await retryPayment(payment.id)).status);
      const { redirectUrl } = await initPayment(payment.id);
      if (!mounted.current) return;
      if (!redirectUrl) throw new Error('missing redirectUrl');
      await WebBrowser.openBrowserAsync(redirectUrl);
      setOpened(true);
    } catch (err: unknown) {
      setProblem(
        isConflict(err)
          ? { text: toUserMessage(err) }
          : {
              title: 'No pudimos abrir Wompi.',
              text: `${nextStep(err)} El plazo sigue corriendo.`,
            },
      );
      await load();
    }
    setStep('idle');
  };

  const retryDemo = async () => {
    setStep('retrying');
    setProblem(null);
    try {
      applyPaymentStatus((await retryPayment(payment.id)).status);
    } catch (err: unknown) {
      setProblem({
        text: toUserMessage(err, 'No pudimos reintentar el pago.'),
      });
      await load();
    }
    setStep('idle');
  };

  const simulate = async (result: SimulatedResult) => {
    setStep('simulating');
    setProblem(null);
    try {
      applyPaymentStatus((await simulatePayment(payment.id, result)).status);
    } catch (err: unknown) {
      setProblem({ text: toUserMessage(err, 'No pudimos enviar el pago.') });
      await load();
    }
    setStep('idle');
  };

  const handleCancel = async () => {
    setCancel('sending');
    setProblem(null);
    try {
      await updateServiceStatus(serviceId, 'CANCELLED');
      backToService();
      return;
    } catch (err: unknown) {
      setProblem({
        text: toUserMessage(err, 'No pudimos cancelar la solicitud.'),
      });
      await load();
    }
    setCancel('idle');
  };

  const body = () => {
    if (timeUp) {
      return (
        <Waiting title="Se cumplió el plazo">
          Estamos revisando cómo quedó su pago. Esta pantalla se actualiza sola.
        </Waiting>
      );
    }
    if (step === 'simulating') {
      return <Waiting title="Procesando el pago…">No cierre la app.</Waiting>;
    }
    if (verifying) {
      return (
        <Waiting title="Verificando el pago…">
          Si ya pagó en Wompi, espere unos segundos. Esta pantalla se actualiza
          sola.
        </Waiting>
      );
    }
    return (
      <>
        {rejected && !problem && (
          <Alert
            variant="danger"
            icon={CircleX}
            title={demo ? 'El pago fue rechazado.' : 'Wompi rechazó el pago.'}
          >
            No se le cobró nada. Puede intentarlo otra vez, con el mismo medio o
            con otro, mientras no venza el plazo.
          </Alert>
        )}
        <Card>
          <Text className="font-semibold text-overline uppercase text-muted-foreground">
            Reserva a pagar ahora
          </Text>
          <Text className="font-heading text-amount">{reserve}</Text>
          {!rejected && !problem && (
            <Text className="text-caption text-muted-foreground">
              La recibe Destrabe. Hace parte del precio, no es un recargo.
            </Text>
          )}
          <View className="gap-2.5 border-t border-border pt-3.5">
            <AmountRow label="Precio de la grúa" amount={payment.amount} />
            <AmountRow
              label="Reserva, por la app"
              amount={payment.commission}
            />
            <AmountRow
              label="Le paga al operador, directo"
              amount={payment.operatorAmount}
            />
          </View>
        </Card>
        {demo ? (
          <Alert variant="warning" title="Pago de demostración.">
            No se cobra dinero.
          </Alert>
        ) : (
          !rejected &&
          !problem && (
            <View className="flex-row gap-2">
              <Icon as={Lock} size={18} className="text-muted-foreground" />
              <Text className="flex-1 text-body-sm text-muted-foreground">
                Se abre Wompi en el navegador. Puede pagar con Nequi, PSE,
                Bancolombia, Daviplata o tarjeta. Al terminar, vuelva a
                Destrabe.
              </Text>
            </View>
          )
        )}
      </>
    );
  };

  const payButton = () => {
    if (demo && rejected) {
      return (
        <Button size="lg" loading={busy} onPress={() => void retryDemo()}>
          <Text>Reintentar el pago</Text>
        </Button>
      );
    }
    if (demo) {
      return (
        <>
          <Button size="lg" onPress={() => void simulate('approved')}>
            <Text>Simular pago aprobado</Text>
          </Button>
          <Button variant="outline" onPress={() => void simulate('rejected')}>
            <Text>Simular rechazo</Text>
          </Button>
        </>
      );
    }
    const label = rejected ? 'Reintentar el pago' : `Pagar reserva ${reserve}`;
    return (
      <Button size="lg" loading={busy} onPress={() => void openWompi()}>
        <Text>{busy ? 'Abriendo Wompi…' : label}</Text>
        {!busy && (
          <Icon
            as={ExternalLink}
            size={18}
            className="text-primary-foreground"
          />
        )}
      </Button>
    );
  };

  return (
    <Screen>
      <ScrollView contentContainerClassName="gap-3.5 p-4">
        {heading}
        {payment.dueAt && (
          <ReserveCountdown dueAt={payment.dueAt} remaining={remaining} />
        )}
        {problem && (
          <Alert variant="danger" title={problem.title}>
            {problem.text}
          </Alert>
        )}
        {body()}
      </ScrollView>
      {!timeUp && step !== 'simulating' && (
        <Footer>
          {verifying ? (
            <Button
              variant="outline"
              loading={busy}
              onPress={() => void openWompi()}
            >
              <Text>{busy ? 'Abriendo Wompi…' : 'Volver a abrir Wompi'}</Text>
            </Button>
          ) : (
            <>
              {payButton()}
              <Button
                variant="ghost"
                disabled={busy}
                onPress={() => setCancel('asking')}
              >
                <Text className={busy ? undefined : 'text-danger-foreground'}>
                  Cancelar solicitud, sin costo
                </Text>
              </Button>
            </>
          )}
        </Footer>
      )}
      <AlertDialog
        visible={!timeUp && cancel !== 'idle'}
        title="¿Cancelar la solicitud?"
        description="No tiene costo porque todavía no ha pagado la reserva. El operador queda libre y la solicitud se cierra."
        confirmLabel="Sí, cancelar la solicitud"
        confirmVariant="destructive-outline"
        cancelLabel="Seguir con el pago"
        loading={cancel === 'sending'}
        onConfirm={() => void handleCancel()}
        onCancel={() => setCancel('idle')}
      />
    </Screen>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView
      edges={['bottom', 'left', 'right']}
      className="flex-1 bg-background"
    >
      {children}
    </SafeAreaView>
  );
}

function Loading() {
  return (
    <View className="p-4">
      <SkeletonCard />
    </View>
  );
}

function Waiting({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="items-center gap-3 py-6">
      <ActivityIndicator size="large" className="text-asfalto" />
      <Text
        role="heading"
        className="text-center font-heading-semibold text-h3"
      >
        {title}
      </Text>
      <Text className="text-center text-body-sm text-muted-foreground">
        {children}
      </Text>
    </Card>
  );
}
