import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View, ActivityIndicator } from 'react-native';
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
  Lock,
  WifiOff,
} from 'lucide-react-native';
import { Footer } from '../../components/Footer';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { Icon } from '../../components/ui/icon';
import { SkeletonCard } from '../../components/ui/skeleton';
import { Text } from '../../components/ui/text';
import {
  initPayment,
  simulatePayment,
  type SimulatedResult,
} from '../../lib/apiPayments';
import { listQuotes } from '../../lib/apiQuotes';
import { getService } from '../../lib/apiServices';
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
type PaymentState =
  'idle' | 'processing' | 'initiating' | 'browser' | 'polling' | 'timeout';

const POLL_INTERVAL = 3000;
const TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

const STATUS_MSGS = {
  initiating: 'Iniciando pago...',
  browser: 'Completa el pago en el navegador...',
  polling: 'Verificando estado del pago...',
  timeout: 'Pago pendiente, revisa más tarde',
};

export default function PaymentScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { serviceId, paymentId } = route.params;

  const [state, setState] = useState<PaymentState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [service, setService] = useState<ServiceItem | null>(null);
  const [truckType, setTruckType] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const features = featuresStore((s) => s.features);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startTimeRef = useRef<number>(0);
  const payment = service?.payment ?? null;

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

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const pollPayment = () => {
    startTimeRef.current = Date.now();
    setState('polling');

    // Timeout after 5 minutes
    timeoutRef.current = setTimeout(() => {
      stopPolling();
      setState('timeout');
    }, TIMEOUT_MS);

    pollTimerRef.current = setInterval(async () => {
      try {
        const fresh = await getService(serviceId);
        if (fresh.payment && fresh.payment.status !== 'PENDING') {
          stopPolling();
          setService(fresh);
          setState('idle');
        }
        // else keep polling
      } catch {
        // ignore polling errors
      }
    }, POLL_INTERVAL);
  };

  const handlePay = async () => {
    setState('initiating');
    setError(null);
    try {
      const result = await initPayment(paymentId);
      if (!result.redirectUrl) {
        setError('No se pudo obtener la URL de pago');
        setState('idle');
        return;
      }

      // Open the MP sandbox in the system browser
      setState('browser');
      await WebBrowser.openBrowserAsync(result.redirectUrl);

      // Browser closed — start polling
      pollPayment();
    } catch (err: unknown) {
      setError(toUserMessage(err, 'Error al iniciar pago'));
      setState('idle');
    }
  };

  const handleSimulate = async (result: SimulatedResult) => {
    setState('processing');
    setError(null);
    try {
      const { status } = await simulatePayment(paymentId, result);
      setService((current) =>
        current?.payment
          ? { ...current, payment: { ...current.payment, status } }
          : current,
      );
    } catch (err: unknown) {
      setError(toUserMessage(err, 'No pudimos enviar el pago.'));
      await load();
    }
    setState('idle');
  };

  const showSimulation = canSimulatePayment(
    features,
    payment?.status ?? 'PENDING',
  );

  // Tras aceptar, Pago reemplaza al detalle: `popTo` lo abre aunque no esté.
  const backToService = () => nav.popTo('ServiceDetail', { serviceId });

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

  if (state === 'processing') {
    return (
      <Screen>
        <Waiting title="Procesando el pago…">No cierre la app.</Waiting>
      </Screen>
    );
  }

  if (state !== 'idle') {
    return (
      <Screen>
        <View className="flex-1 items-center justify-center gap-4 p-6">
          {state !== 'timeout' && <ActivityIndicator size="large" />}
          <Text>{STATUS_MSGS[state]}</Text>
          {state === 'timeout' && (
            <Button onPress={handlePay}>
              <Text>Reintentar</Text>
            </Button>
          )}
        </View>
      </Screen>
    );
  }

  const cancelled = service.status === 'CANCELLED';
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
          <Button size="lg" onPress={backToService}>
            <Text>Volver al servicio</Text>
          </Button>
        </Footer>
      </Screen>
    );
  }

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
        {showSimulation ? (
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
        {error && <Alert variant="danger">{error}</Alert>}
      </ScrollView>
      <Footer>
        {showSimulation ? (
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
          <Button size="lg" onPress={handlePay}>
            <Text>Pagar {total}</Text>
            <Icon
              as={ExternalLink}
              size={18}
              className="text-primary-foreground"
            />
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

function Waiting({ title, children }: { title: string; children: string }) {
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
