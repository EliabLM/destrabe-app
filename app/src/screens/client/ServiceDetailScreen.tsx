import React, { useCallback, useEffect, useRef, useState } from 'react';
import { OFFLINE_MESSAGE, toUserMessage } from '../../lib/userMessage';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useFocusEffect,
  useIsFocused,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { CircleAlert, WifiOff } from 'lucide-react-native';
import { EmptyState } from '../../components/ui/empty-state';
import { Skeleton, SkeletonCard } from '../../components/ui/skeleton';
import { QuoteCard } from '../../components/QuoteCard';
import { ServiceCard } from '../../components/ServiceCard';
import { Alert } from '../../components/ui/alert';
import { AlertDialog } from '../../components/ui/alert-dialog';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Text } from '../../components/ui/text';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import type { ClientStackParamList } from '../../navigation/ClientStack';
import { getService } from '../../lib/apiServices';
import {
  listQuotes,
  acceptQuote,
  quoteChangedAmount,
} from '../../lib/apiQuotes';
import type { QuoteItem } from '../../lib/apiQuotes';
import type { ServiceItem } from '../../stores/servicesStore';
import { paymentTarget } from '../../lib/paymentFlow';
import { formatCop } from '../../lib/format';

type Nav = NativeStackNavigationProp<ClientStackParamList, 'ServiceDetail'>;
type Route = RouteProp<ClientStackParamList, 'ServiceDetail'>;

const POLL_MS = 5_000;

/** Por qué no hay nada que mostrar. */
type LoadError = { missing: true } | { missing: false; message: string };

/** Aviso de un botón tras intentar aceptar. */
interface Notice {
  title: string;
  text: string;
  button: string;
}

export default function ServiceDetailScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { serviceId } = route.params;

  const [service, setService] = useState<ServiceItem | null>(null);
  const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // Orden de las consultas: una respuesta vieja no pisa a una más nueva.
  const sent = useRef(0);
  const applied = useRef(0);

  const shouldPoll =
    service?.status === 'PENDING' || service?.status === 'QUOTED';
  const offline =
    !service &&
    loadError?.missing === false &&
    loadError.message === OFFLINE_MESSAGE;

  const fetchServiceAndQuotes = useCallback(async () => {
    const order = ++sent.current;
    try {
      const [svc, qs] = await Promise.all([
        getService(serviceId),
        listQuotes(serviceId),
      ]);
      if (order < applied.current) return;
      applied.current = order;
      setService(svc);
      setQuotes(qs);
      setLoadError(null);
    } catch (err: unknown) {
      // Con datos en pantalla se conservan; sin ellos se explica el fallo.
      if (order < applied.current) return;
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      setLoadError(
        status === 404
          ? { missing: true }
          : { missing: false, message: toUserMessage(err) },
      );
    }
  }, [serviceId]);

  // Al abrir y al volver a la pantalla (p. ej. desde Pago)
  useFocusEffect(
    useCallback(() => {
      fetchServiceAndQuotes();
    }, [fetchServiceAndQuotes]),
  );

  // Cada 5 s mientras algo pueda cambiar y la pantalla esté a la vista.
  const focused = useIsFocused();
  const polling = focused && (shouldPoll || offline);
  useEffect(() => {
    if (!polling) return;
    const id = setInterval(fetchServiceAndQuotes, POLL_MS);
    return () => clearInterval(id);
  }, [polling, fetchServiceAndQuotes]);

  const retry = () => {
    setLoadError(null);
    void fetchServiceAndQuotes();
  };

  const handleAccept = async (quoteId: string, expectedAmount: number) => {
    setAcceptingId(quoteId);
    setActionError(null);
    try {
      await acceptQuote(quoteId, expectedAmount);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      const changedTo = quoteChangedAmount(err);
      if (changedTo !== null) {
        // #62: el operador cambió el precio; se muestra el nuevo para decidir.
        setNotice({
          title: 'El operador cambió el precio',
          text: `La cotización ahora es de ${formatCop(changedTo)}. Revísela y vuelva a decidir.`,
          button: 'Ver cotizaciones',
        });
      } else if (status === 409 || status === 404) {
        setNotice({
          title: 'Ya no disponible',
          text: 'Este servicio ya no acepta cotizaciones. Puede que haya vencido o que ya aceptó otra.',
          button: 'Entendido',
        });
      } else {
        setActionError(toUserMessage(err));
      }
      await fetchServiceAndQuotes();
      setAcceptingId(null);
      return;
    }
    try {
      // El pago se crea al aceptar: se lee el servicio para saber a dónde ir.
      const target = paymentTarget(await getService(serviceId));
      if (target) {
        nav.replace('Payment', target);
        return;
      }
    } catch {
      // La aceptación ya quedó: el detalle se actualiza abajo.
    }
    await fetchServiceAndQuotes();
    setAcceptingId(null);
  };

  const payTarget = service ? paymentTarget(service) : null;

  if (!service) {
    return (
      <SafeAreaView
        edges={['bottom', 'left', 'right']}
        className="flex-1 bg-background"
      >
        {!loadError ? (
          <View className="gap-3.5 p-4">
            <SkeletonCard />
            <Skeleton className="h-3.5 w-32" />
            <SkeletonCard />
          </View>
        ) : loadError.missing ? (
          <EmptyState
            icon={CircleAlert}
            tone="warning"
            title="No encontramos este servicio"
            description="Puede que ya no exista o que no sea suyo."
            actionLabel="Volver a mis servicios"
            onAction={() => nav.popTo('ServicesList')}
          />
        ) : (
          <EmptyState
            icon={offline ? WifiOff : CircleAlert}
            tone="danger"
            title={offline ? 'Sin conexión' : 'No pudimos cargar el servicio'}
            description={
              offline
                ? 'Revise su internet e inténtelo de nuevo.'
                : loadError.message
            }
            actionLabel="Reintentar"
            onAction={retry}
          />
        )}
      </SafeAreaView>
    );
  }

  const open = service.status === 'PENDING' || service.status === 'QUOTED';

  return (
    <SafeAreaView
      edges={['bottom', 'left', 'right']}
      className="flex-1 bg-background"
    >
      <ScrollView contentContainerClassName="gap-3.5 p-4">
        <ServiceCard service={service} full />

        {actionError && <Alert variant="danger">{actionError}</Alert>}

        {payTarget && (
          <Button onPress={() => nav.navigate('Payment', payTarget)}>
            <Text>Ir a pagar</Text>
          </Button>
        )}

        {quotes.length > 0 ? (
          <>
            <SectionTitle>
              {quotes.length === 1
                ? '1 cotización'
                : `${quotes.length} cotizaciones`}
            </SectionTitle>
            {quotes.map((quote) => (
              <QuoteCard
                key={quote.id}
                amount={quote.amount}
                estimatedMinutes={quote.estimatedMinutes}
                truckType={quote.operator?.truckType}
                licensePlate={quote.operator?.licensePlate}
                note={quote.note}
                accepting={acceptingId === quote.id}
                disabled={acceptingId !== null}
                onAccept={
                  service.status === 'QUOTED'
                    ? () => handleAccept(quote.id, quote.amount)
                    : undefined
                }
              />
            ))}
          </>
        ) : open ? (
          <>
            <SectionTitle>Cotizaciones</SectionTitle>
            <Card className="items-center gap-3 py-6">
              <ActivityIndicator size="large" className="text-asfalto" />
              <Text className="font-heading-semibold text-h3">
                Esperando cotizaciones
              </Text>
              <Text className="text-center text-body-sm text-muted-foreground">
                Los operadores cercanos ya ven su solicitud. Esta pantalla se
                actualiza sola.
              </Text>
            </Card>
            <Alert variant="info">
              Si no acepta una cotización en 15 minutos, la solicitud se
              cancela.
            </Alert>
          </>
        ) : null}
      </ScrollView>
      <AlertDialog
        visible={notice !== null}
        title={notice?.title ?? ''}
        description={notice?.text}
        confirmLabel={notice?.button ?? ''}
        onConfirm={() => setNotice(null)}
      />
    </SafeAreaView>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text role="heading" className="font-semibold text-body-sm">
      {children}
    </Text>
  );
}
