import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import * as WebBrowser from 'expo-web-browser';
import {
  CircleAlert,
  CircleCheck,
  CircleX,
  ExternalLink,
  Hourglass,
  Lock,
  WifiOff,
} from 'lucide-react-native';
import { Footer } from '../../components/Footer';
import { Alert } from '../../components/ui/alert';
import { AlertDialog } from '../../components/ui/alert-dialog';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { Icon } from '../../components/ui/icon';
import { SkeletonCard } from '../../components/ui/skeleton';
import { Text } from '../../components/ui/text';
import {
  initPayment,
  retryPayment,
  simulatePayment,
  type SimulatedResult,
} from '../../lib/apiPayments';
import { listQuotes } from '../../lib/apiQuotes';
import { getService, updateServiceStatus } from '../../lib/apiServices';
import { formatCop } from '../../lib/format';
import { canSimulatePayment } from '../../lib/paymentFlow';
import { paymentLabel, serviceTypeLabel } from '../../lib/status';
import { OFFLINE_MESSAGE, toUserMessage } from '../../lib/userMessage';
import { featuresStore } from '../../stores/featuresStore';
import type { ServiceItem } from '../../stores/servicesStore';
import type { ClientStackParamList } from '../../navigation/ClientStack';

type Nav = NativeStackNavigationProp<ClientStackParamList, 'Payment'>;
type Route = RouteProp<ClientStackParamList, 'Payment'>;

/** En qué va la acción en curso; el resultado sale de `payment.status`. */
type Step = 'idle' | 'processing' | 'opening' | 'verifying' | 'unconfirmed';

/** Aviso de una acción que no salió. */
interface Problem {
  title?: string;
  text: string;
}

const POLL_MS = 3000;
const GIVE_UP_MS = 5 * 60 * 1000;

const isSettled = ({ payment }: ServiceItem) =>
  Boolean(payment) && payment?.status !== 'PENDING';

export default function PaymentScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { serviceId, paymentId } = route.params;

  const [service, setService] = useState<ServiceItem | null>(null);
  const [truckType, setTruckType] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('idle');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [checking, setChecking] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [cancel, setCancel] = useState<'idle' | 'asking' | 'sending'>('idle');
  const features = featuresStore((s) => s.features);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** Importes y estado salen del backend; la app no los recalcula. */
  const load = useCallback(async () => {
    try {
      const fresh = await getService(serviceId);
      setService(fresh);
      setLoadError(null);
      // El vehículo solo completa el resumen: si falla, queda el tipo.
      const quotes = await listQuotes(serviceId).catch(() => []);
      const accepted = quotes.find((q) => q.id === fresh.acceptedQuoteId);
      setTruckType(accepted?.operator?.truckType ?? null);
    } catch (err: unknown) {
      setLoadError(toUserMessage(err));
    }
  }, [serviceId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Verifica al volver de MercadoPago; al salir del paso se detiene.
  useEffect(() => {
    if (step !== 'verifying') return;
    let active = true;
    const check = async () => {
      try {
        const fresh = await getService(serviceId);
        if (!active || !isSettled(fresh)) return false;
        setService(fresh);
        setStep('idle');
        return true;
      } catch {
        return false; // Se vuelve a intentar en la siguiente consulta.
      }
    };
    void check();
    const poll = setInterval(check, POLL_MS);
    const giveUp = setTimeout(async () => {
      clearInterval(poll);
      // Los relojes se pausan con la app en segundo plano: se mira otra vez.
      if (!(await check()) && active) setStep('unconfirmed');
    }, GIVE_UP_MS);
    return () => {
      active = false;
      clearInterval(poll);
      clearTimeout(giveUp);
    };
  }, [step, serviceId]);

  const handlePay = async () => {
    setStep('opening');
    setProblem(null);
    try {
      const { redirectUrl } = await initPayment(paymentId);
      if (!mounted.current) return;
      if (!redirectUrl) {
        setProblem({
          title: 'No pudimos iniciar el pago.',
          text: 'Inténtelo en unos minutos.',
        });
        setStep('idle');
        return;
      }
      // En Android resuelve al abrir; el cliente vuelve a la app a mano.
      await WebBrowser.openBrowserAsync(redirectUrl);
      setStep('verifying');
    } catch (err: unknown) {
      setProblem({
        title: 'No pudimos iniciar el pago.',
        text: toUserMessage(err, 'Inténtelo en unos minutos.'),
      });
      await load();
      setStep('idle');
    }
  };

  /** El estado que responde el backend a una acción sobre el pago. */
  const setPaymentStatus = (status: string) =>
    setService((current) =>
      current?.payment
        ? { ...current, payment: { ...current.payment, status } }
        : current,
    );

  const handleSimulate = async (result: SimulatedResult) => {
    setStep('processing');
    setProblem(null);
    try {
      const { status } = await simulatePayment(paymentId, result);
      setPaymentStatus(status);
    } catch (err: unknown) {
      setProblem({ text: toUserMessage(err, 'No pudimos enviar el pago.') });
      await load();
    }
    setStep('idle');
  };

  /** Solo consulta: con el pago pendiente no se inicia otro cobro. */
  const checkAgain = async () => {
    setChecking(true);
    setProblem(null);
    try {
      const fresh = await getService(serviceId);
      if (isSettled(fresh)) {
        setService(fresh);
        setStep('idle');
      }
    } catch (err: unknown) {
      setProblem({ text: toUserMessage(err) });
    }
    setChecking(false);
  };

  const handleRetry = async () => {
    setRetrying(true);
    setProblem(null);
    try {
      setPaymentStatus((await retryPayment(paymentId)).status);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      const fallback = 'No pudimos reintentar el pago.';
      setProblem({
        text: status === 404 ? fallback : toUserMessage(err, fallback),
      });
      await load();
    }
    setRetrying(false);
  };

  // Tras aceptar, Pago reemplaza al detalle: `popTo` lo abre aunque no esté.
  const backToService = () => nav.popTo('ServiceDetail', { serviceId });

  const handleCancel = async () => {
    setCancel('sending');
    setProblem(null);
    try {
      await updateServiceStatus(serviceId, 'CANCELLED');
      backToService();
      return;
    } catch (err: unknown) {
      setProblem({
        text: toUserMessage(err, 'No pudimos cancelar el servicio.'),
      });
      await load();
    }
    setCancel('idle');
  };

  const retryLoad = () => {
    setLoadError(null);
    void load();
  };

  if (!service) {
    const offline = loadError === OFFLINE_MESSAGE;
    return (
      <Screen>
        {!loadError ? (
          <View className="p-4">
            <SkeletonCard />
          </View>
        ) : (
          <EmptyState
            icon={offline ? WifiOff : CircleAlert}
            tone="danger"
            title={offline ? 'Sin conexión' : 'No pudimos cargar el pago'}
            description={
              offline ? 'Revise su internet e inténtelo de nuevo.' : loadError
            }
            actionLabel="Reintentar"
            onAction={retryLoad}
          />
        )}
      </Screen>
    );
  }

  const { payment } = service;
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

  const total = formatCop(payment.amount);

  if (step === 'processing') {
    return (
      <Screen>
        <Waiting title="Procesando el pago…">No cierre la app.</Waiting>
      </Screen>
    );
  }

  if (step === 'verifying') {
    return (
      <Screen>
        <Waiting title="Verificando el pago…">
          Si ya pagó en MercadoPago, espere unos segundos. Revisamos cada 3
          segundos.
        </Waiting>
      </Screen>
    );
  }

  if (step === 'unconfirmed') {
    return (
      <Screen>
        <EmptyState
          icon={Hourglass}
          tone="warning"
          title="El pago sigue pendiente"
          description="Aún no recibimos la confirmación de MercadoPago. Consulte de nuevo antes de volver a pagar, para no pagar dos veces."
        />
        <Footer>
          {problem && <Alert variant="danger">{problem.text}</Alert>}
          <Button size="lg" loading={checking} onPress={checkAgain}>
            <Text>Consultar de nuevo</Text>
          </Button>
          <Button variant="ghost" onPress={backToService}>
            <Text>Volver al servicio</Text>
          </Button>
        </Footer>
      </Screen>
    );
  }

  const cancelled = service.status === 'CANCELLED';
  // Solo un servicio Activo puede reabrir su pago o cancelarse (#81).
  const rejected = service.status === 'ACTIVE' && payment.status === 'FAILED';
  if (payment.status !== 'PENDING' || cancelled) {
    return (
      <Screen>
        {payment.status === 'CONFIRMED' ? (
          <EmptyState
            icon={CircleCheck}
            tone="success"
            title="Pago confirmado"
            description={`Pagó ${total}. El operador ya puede completar el servicio.`}
          />
        ) : cancelled ? (
          <EmptyState
            icon={CircleX}
            title="Este servicio fue cancelado"
            description="No hay nada que pagar."
          />
        ) : payment.status === 'FAILED' ? (
          <EmptyState
            icon={CircleX}
            tone="danger"
            title="El pago fue rechazado"
            description="Puede intentarlo de nuevo o cancelar el servicio."
          />
        ) : (
          <EmptyState icon={CircleAlert} title={paymentLabel(payment.status)} />
        )}
        <Footer>
          {problem && <Alert variant="danger">{problem.text}</Alert>}
          {rejected ? (
            <>
              <Button
                size="lg"
                loading={retrying}
                disabled={cancel !== 'idle'}
                onPress={handleRetry}
              >
                <Text>Reintentar el pago</Text>
              </Button>
              <Button
                variant="destructive-outline"
                disabled={retrying}
                onPress={() => setCancel('asking')}
              >
                <Text>Cancelar servicio</Text>
              </Button>
            </>
          ) : (
            <Button size="lg" onPress={backToService}>
              <Text>Volver al servicio</Text>
            </Button>
          )}
        </Footer>
        <AlertDialog
          visible={rejected && cancel !== 'idle'}
          title="¿Cancelar el servicio?"
          description="El operador dejará de atenderlo y no podrá recuperarlo."
          confirmLabel="Sí, cancelar el servicio"
          cancelLabel="Volver"
          loading={cancel === 'sending'}
          onConfirm={handleCancel}
          onCancel={() => setCancel('idle')}
        />
      </Screen>
    );
  }

  const demo = canSimulatePayment(features, payment.status);
  const opening = step === 'opening';

  return (
    <Screen>
      <ScrollView contentContainerClassName="gap-3.5 p-4">
        <Card className="gap-3.5">
          <Text className="font-semibold text-body-sm text-muted-foreground">
            Total a pagar
          </Text>
          <Text className="font-heading text-[40px] leading-[44px]">
            {total}
          </Text>
          <View className="flex-row justify-between gap-3 border-t border-border pt-3.5">
            <Text className="text-body-sm text-muted-foreground">Servicio</Text>
            <Text className="flex-1 text-right font-semibold text-body-sm">
              {[serviceTypeLabel(service.type), truckType]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        </Card>
        {demo ? (
          <Alert variant="warning" title="Pago de demostración.">
            No se cobra dinero.
          </Alert>
        ) : (
          <View className="flex-row gap-2">
            <Icon as={Lock} size={18} className="text-muted-foreground" />
            <Text className="flex-1 text-body-sm text-muted-foreground">
              Al tocar Pagar se abre MercadoPago en el navegador. Cuando
              termine, vuelva a Destrabe y verificamos el pago.
            </Text>
          </View>
        )}
        {problem && (
          <Alert variant="danger" title={problem.title}>
            {problem.text}
          </Alert>
        )}
      </ScrollView>
      <Footer>
        {demo ? (
          <>
            <Button size="lg" onPress={() => handleSimulate('approved')}>
              <Text>Simular pago aprobado</Text>
            </Button>
            <Button
              variant="outline"
              onPress={() => handleSimulate('rejected')}
            >
              <Text>Simular rechazo</Text>
            </Button>
          </>
        ) : (
          <Button size="lg" loading={opening} onPress={handlePay}>
            <Text>{opening ? 'Abriendo MercadoPago…' : `Pagar ${total}`}</Text>
            {!opening && (
              <Icon
                as={ExternalLink}
                size={18}
                className="text-primary-foreground"
              />
            )}
          </Button>
        )}
      </Footer>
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

function Waiting({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View className="flex-1 items-center justify-center gap-3 p-6">
      <ActivityIndicator size="large" className="text-asfalto" />
      <Text role="heading" className="text-center font-heading text-h2">
        {title}
      </Text>
      <Text className="max-w-xs text-center text-muted-foreground">
        {children}
      </Text>
    </View>
  );
}
