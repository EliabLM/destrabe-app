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
import { PAYMENT_DEADLINE_MINUTES } from '@destrabe/shared';
import { EmptyState } from '../../components/ui/empty-state';
import { Skeleton, SkeletonCard } from '../../components/ui/skeleton';
import { Footer } from '../../components/Footer';
import { ActiveServiceView } from '../../components/ActiveServiceView';
import { CancelledServiceView } from '../../components/CancelledServiceView';
import { QuoteCard } from '../../components/QuoteCard';
import { RefundCard } from '../../components/RefundCard';
import { ServiceCard } from '../../components/ServiceCard';
import { Alert } from '../../components/ui/alert';
import { AlertDialog } from '../../components/ui/alert-dialog';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Strong } from '../../components/ui/strong';
import { Text } from '../../components/ui/text';
import { Toast } from '../../components/ui/toast';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import type { ClientStackParamList } from '../../navigation/ClientStack';
import { getService, updateServiceStatus } from '../../lib/apiServices';
import { deleteServicePhoto } from '../../lib/apiPhotos';
import { usePhotoConfig } from '../../lib/usePhotoConfig';
import {
  pendingPhotosStore,
  type PendingPhoto,
} from '../../stores/pendingPhotosStore';
import { ServicePhotosCard } from '../../components/photos/ServicePhotosCard';
import {
  listQuotes,
  acceptQuote,
  quoteChangedAmount,
} from '../../lib/apiQuotes';
import type { QuoteItem } from '../../lib/apiQuotes';
import type { ServiceItem } from '../../stores/servicesStore';
import { formatCop } from '../../lib/format';

type Nav = NativeStackNavigationProp<ClientStackParamList, 'ServiceDetail'>;
type Route = RouteProp<ClientStackParamList, 'ServiceDetail'>;

const POLL_MS = 5_000;
const NO_PENDING: PendingPhoto[] = [];

const uploadingMessage = (count: number) =>
  `Solicitud enviada. Subiendo ${count} ${count === 1 ? 'foto' : 'fotos'}…`;

type LoadError = { missing: true } | { missing: false; message: string };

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
  const [chosen, setChosen] = useState<QuoteItem | null>(null);
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [cancel, setCancel] = useState<'idle' | 'asking' | 'sending'>('idle');
  const [toast, setToast] = useState<string | null>(() => {
    const uploading = (
      pendingPhotosStore.getState().byService[serviceId] ?? NO_PENDING
    ).filter((photo) => photo.status === 'uploading').length;
    return uploading > 0 ? uploadingMessage(uploading) : null;
  });
  const photoConfig = usePhotoConfig();
  const pending = pendingPhotosStore(
    (s) => s.byService[serviceId] ?? NO_PENDING,
  );
  const uploaded = pendingPhotosStore((s) => s.uploaded);
  const [removingPhoto, setRemovingPhoto] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const sent = useRef(0);
  const applied = useRef(0);

  const live =
    service?.status === 'PENDING' ||
    service?.status === 'QUOTED' ||
    service?.status === 'AWAITING_PAYMENT' ||
    service?.status === 'ACTIVE';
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

  useFocusEffect(
    useCallback(() => {
      fetchServiceAndQuotes();
    }, [fetchServiceAndQuotes]),
  );

  const focused = useIsFocused();
  const polling = focused && (live || offline);
  useEffect(() => {
    if (!polling) return;
    const id = setInterval(fetchServiceAndQuotes, POLL_MS);
    return () => clearInterval(id);
  }, [polling, fetchServiceAndQuotes]);

  const firstUpload = useRef(uploaded);
  useEffect(() => {
    if (uploaded === firstUpload.current) return;
    firstUpload.current = uploaded;
    void fetchServiceAndQuotes();
  }, [uploaded, fetchServiceAndQuotes]);

  const retry = () => {
    setLoadError(null);
    void fetchServiceAndQuotes();
  };

  const handleAccept = async (quote: QuoteItem) => {
    setAsking(false);
    setAcceptingId(quote.id);
    setActionError(null);
    try {
      await acceptQuote(quote.id, quote.amount);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      const changedTo = quoteChangedAmount(err);
      if (changedTo !== null) {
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
    nav.replace('Payment', { serviceId });
  };

  const handleRemovePhoto = async () => {
    const photoId = removingPhoto;
    setRemovingPhoto(null);
    if (!photoId) return;
    setActionError(null);
    try {
      await deleteServicePhoto(serviceId, photoId);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      if (status !== 409) {
        setActionError(toUserMessage(err, 'No pudimos quitar la foto.'));
      }
    }
    await fetchServiceAndQuotes();
  };

  const handleCancel = async () => {
    setCancel('sending');
    setActionError(null);
    try {
      await updateServiceStatus(serviceId, 'CANCELLED');
      setToast('Solicitud cancelada.');
    } catch (err: unknown) {
      setActionError(toUserMessage(err, 'No pudimos cancelar la solicitud.'));
    }
    await fetchServiceAndQuotes();
    setCancel('idle');
  };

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

  const { status, payment, operator, refund } = service;
  const open = status === 'PENDING' || status === 'QUOTED';
  const accepted = quotes.find((q) => q.id === service.acceptedQuoteId);
  const listed = accepted ? [accepted] : quotes;
  const reserving = status === 'AWAITING_PAYMENT';
  const photos = service.photos ?? [];
  const cancellable = open || reserving;
  const unpaid = reserving && payment?.status === 'PENDING';
  const rejected = reserving && payment?.status === 'FAILED';
  const goToPayment = () => nav.navigate('Payment', { serviceId });

  const refunds = (
    <>
      {refund && (
        <Alert
          variant="warning"
          title={
            refund.late
              ? `Su pago de ${formatCop(refund.amount)} llegó después del plazo.`
              : `Recibimos ${formatCop(refund.amount)} que no se usaron para este servicio.`
          }
        >
          {refund.late
            ? 'No se usó para este servicio: lo marcamos para devolución.'
            : 'Los marcamos para devolución.'}
          {open && ' Su solicitud sigue recibiendo cotizaciones.'}
        </Alert>
      )}
      {service.refundCases?.map((item) => (
        <RefundCard key={item.id} refundCase={item} />
      ))}
    </>
  );

  if (status === 'ACTIVE' && payment?.status === 'CONFIRMED' && operator) {
    return (
      <SafeAreaView
        edges={['bottom', 'left', 'right']}
        className="flex-1 bg-background"
      >
        <ActiveServiceView
          service={service}
          operator={operator}
          payment={payment}
          estimatedMinutes={accepted?.estimatedMinutes}
          onChanged={fetchServiceAndQuotes}
        >
          {refunds}
        </ActiveServiceView>
      </SafeAreaView>
    );
  }
  if (status === 'CANCELLED' && service.cancelledBy) {
    return (
      <SafeAreaView
        edges={['bottom', 'left', 'right']}
        className="flex-1 bg-background"
      >
        <CancelledServiceView
          service={service}
          onNewService={() => nav.navigate('NewService')}
        >
          {refunds}
        </CancelledServiceView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={['bottom', 'left', 'right']}
      className="flex-1 bg-background"
    >
      <ScrollView contentContainerClassName="gap-3.5 p-4">
        <ServiceCard service={service} full />

        {(open || photos.length + pending.length > 0) &&
          (photoConfig || photos.length + pending.length > 0) && (
            <ServicePhotosCard
              serviceId={serviceId}
              photos={photos}
              pending={pending}
              editable={open}
              canAdd={photoConfig != null}
              showFixedNote={reserving}
              onAdd={(uris) =>
                pendingPhotosStore.getState().enqueue(serviceId, uris)
              }
              onRemove={setRemovingPhoto}
              onDiscard={(id) =>
                pendingPhotosStore.getState().discard(serviceId, id)
              }
              onRetry={() => pendingPhotosStore.getState().retry(serviceId)}
            />
          )}

        {refunds}
        {open && payment && !refund && (
          <Alert
            variant="info"
            title="Su solicitud volvió a recibir cotizaciones."
          >
            El operador anterior quedó libre. No tiene que pedir otra grúa.
          </Alert>
        )}

        {actionError && <Alert variant="danger">{actionError}</Alert>}

        {listed.length > 0 ? (
          <>
            <SectionTitle>
              {accepted
                ? 'Cotización aceptada'
                : listed.length === 1
                  ? '1 cotización'
                  : `${listed.length} cotizaciones`}
            </SectionTitle>
            {status === 'QUOTED' && (
              <Alert variant="info">
                Cada precio ya incluye la{' '}
                <Text className="font-semibold text-body-sm text-info-foreground">
                  reserva
                </Text>
                : la recibe Destrabe y la paga por la app. El resto se lo paga
                directo al operador.
              </Alert>
            )}
            {listed.map((quote) => (
              <QuoteCard
                key={quote.id}
                amount={quote.amount}
                estimatedMinutes={quote.estimatedMinutes}
                truckType={quote.operator?.truckType}
                operatorId={quote.operatorProfileId}
                hasPhoto={quote.operator?.hasPhoto}
                photoVersion={quote.operator?.photoVersion}
                reserve={quote.commission}
                direct={quote.operatorAmount}
                note={quote.note}
                selected={Boolean(accepted)}
                accepting={acceptingId === quote.id}
                disabled={acceptingId !== null}
                onAccept={
                  status === 'QUOTED'
                    ? () => {
                        setChosen(quote);
                        setAsking(true);
                      }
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
        ) : status === 'CANCELLED' ? (
          <>
            <SectionTitle>Cotizaciones</SectionTitle>
            <Card className="items-center py-5">
              <Text className="text-center text-body-sm text-muted-foreground">
                Este servicio fue cancelado y no recibió cotizaciones.
              </Text>
            </Card>
          </>
        ) : null}

        {unpaid && (
          <Alert variant="warning" title="Falta pagar la reserva.">
            El servicio se confirma cuando pague la reserva.
          </Alert>
        )}
        {rejected && <Alert variant="danger">El pago fue rechazado.</Alert>}
        {status === 'COMPLETED' && (
          <Alert variant="success">Servicio completado.</Alert>
        )}
        {status === 'CANCELLED' && listed.length > 0 && (
          <Alert variant="neutral">Este servicio fue cancelado.</Alert>
        )}
      </ScrollView>
      {payment && (unpaid || rejected) && (
        <Footer>
          <Button size="lg" onPress={goToPayment}>
            <Text>
              {unpaid
                ? `Ir a pagar ${formatCop(payment.commission)}`
                : 'Ver el pago'}
            </Text>
          </Button>
        </Footer>
      )}
      {cancellable && (
        <Footer>
          <Button
            variant="destructive-outline"
            disabled={acceptingId !== null}
            onPress={() => setCancel('asking')}
          >
            <Text>Cancelar solicitud</Text>
          </Button>
        </Footer>
      )}
      <AlertDialog
        visible={cancellable && cancel !== 'idle'}
        title="¿Cancelar la solicitud?"
        description="Los operadores dejarán de verla y no podrá recuperarla."
        confirmLabel="Sí, cancelar la solicitud"
        cancelLabel="Seguir esperando"
        loading={cancel === 'sending'}
        onConfirm={handleCancel}
        onCancel={() => setCancel('idle')}
      />
      <AlertDialog
        visible={open && removingPhoto !== null}
        title="¿Quitar esta foto?"
        description="Los operadores ya no la verán. Puede agregar otra mientras reciba cotizaciones."
        confirmLabel="Quitar foto"
        confirmVariant="destructive-outline"
        cancelLabel="Volver"
        onConfirm={() => void handleRemovePhoto()}
        onCancel={() => setRemovingPhoto(null)}
      />
      <AlertDialog
        visible={status === 'QUOTED' && asking}
        title={`¿Aceptar la cotización de ${formatCop(chosen?.amount ?? 0)}?`}
        confirmLabel="Aceptar y pagar la reserva"
        confirmVariant="default"
        cancelLabel="Volver"
        onConfirm={() => chosen && void handleAccept(chosen)}
        onCancel={() => setAsking(false)}
      >
        {chosen && (
          <>
            <Text className="text-neutral-foreground">
              Paga <Strong>{formatCop(chosen.commission)} de reserva</Strong>{' '}
              por la app. La recibe Destrabe y hace parte del precio, no es un
              recargo.
            </Text>
            <Text className="text-neutral-foreground">
              Al operador le paga{' '}
              <Strong>{formatCop(chosen.operatorAmount)}</Strong> directo.
            </Text>
            <Text className="text-neutral-foreground">
              Tiene <Strong>{PAYMENT_DEADLINE_MINUTES} minutos</Strong> para
              pagar la reserva. Mientras tanto, el operador espera.
            </Text>
          </>
        )}
      </AlertDialog>
      <AlertDialog
        visible={notice !== null}
        title={notice?.title ?? ''}
        description={notice?.text}
        confirmLabel={notice?.button ?? ''}
        onConfirm={() => setNotice(null)}
      />
      <Toast message={toast} onDismiss={() => setToast(null)} />
    </SafeAreaView>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text
      role="heading"
      className="font-semibold text-overline uppercase text-muted-foreground"
    >
      {children}
    </Text>
  );
}
