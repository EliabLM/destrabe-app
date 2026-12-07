import React, { useCallback, useEffect, useRef, useState } from 'react';
import { OFFLINE_MESSAGE, toUserMessage } from '../../lib/userMessage';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from 'react-native';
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

export default function ServiceDetailScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { serviceId } = route.params;

  const [service, setService] = useState<ServiceItem | null>(null);
  const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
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
    try {
      await acceptQuote(quoteId, expectedAmount);
      // El pago se crea al aceptar: se lee el servicio para saber a dónde ir.
      const accepted = await getService(serviceId);
      const target = paymentTarget(accepted);
      if (target) {
        nav.replace('Payment', target);
      } else {
        setService(accepted);
        Alert.alert('¡Cotización aceptada!', 'El operador está en camino.', [
          { text: 'OK', onPress: () => nav.goBack() },
        ]);
      }
    } catch (err: unknown) {
      const error = err as { response?: { status?: number } };
      const changedTo = quoteChangedAmount(err);
      if (changedTo !== null) {
        // #62: el operador cambió el precio; se muestra el nuevo para decidir.
        Alert.alert(
          'El operador cambió el precio',
          `La cotización ahora es de ${formatCop(changedTo)}. Revísala y vuelve a decidir.`,
          [{ text: 'OK', onPress: () => fetchServiceAndQuotes() }],
        );
      } else if (error?.response?.status === 409) {
        Alert.alert(
          'Ya no disponible',
          'El servicio ya no está disponible para aceptar cotizaciones.',
          [{ text: 'OK', onPress: () => fetchServiceAndQuotes() }],
        );
      } else {
        Alert.alert('Error', toUserMessage(err, 'Error al aceptar cotización'));
      }
    } finally {
      setAcceptingId(null);
    }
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

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.serviceType}>
          {service.type === 'BREAKDOWN' ? 'Avería' : 'Transfer'}
        </Text>
        <View style={styles.badgeRow}>
          <View
            style={[
              styles.badge,
              {
                backgroundColor:
                  service.status === 'ACTIVE'
                    ? '#4caf50'
                    : service.status === 'COMPLETED'
                      ? '#9e9e9e'
                      : '#1a73e8',
              },
            ]}
          >
            <Text style={styles.badgeText}>{service.status}</Text>
          </View>
        </View>
      </View>

      {service.description && (
        <Text style={styles.desc}>{service.description}</Text>
      )}

      {payTarget && (
        <TouchableOpacity
          style={styles.payBtn}
          onPress={() => nav.navigate('Payment', payTarget)}
        >
          <Text style={styles.acceptBtnText}>Ir a pagar</Text>
        </TouchableOpacity>
      )}

      <Text style={styles.sectionTitle}>Cotizaciones</Text>

      {quotes.length === 0 && shouldPoll && (
        <View style={styles.pollingBox}>
          <ActivityIndicator size="small" color="#1a73e8" />
          <Text style={styles.pollingText}>
            Esperando cotizaciones de operadores...
          </Text>
        </View>
      )}

      <FlatList
        data={quotes}
        renderItem={({ item }) => (
          <View style={styles.quoteCard}>
            <View style={styles.quoteRow}>
              <Text style={styles.quoteAmount}>{formatCop(item.amount)}</Text>
              {item.estimatedMinutes && (
                <Text style={styles.quoteTime}>
                  ~{item.estimatedMinutes} min
                </Text>
              )}
            </View>
            {item.operator && (
              <Text style={styles.quoteOperator}>
                {item.operator.truckType} · {item.operator.licensePlate}
                {item.operator.rating != null
                  ? ` · ⭐ ${item.operator.rating.toFixed(1)}`
                  : ''}
              </Text>
            )}
            {item.note && <Text style={styles.quoteNote}>{item.note}</Text>}
            {service.status === 'QUOTED' && (
              <TouchableOpacity
                style={styles.acceptBtn}
                onPress={() => handleAccept(item.id, item.amount)}
                disabled={acceptingId === item.id}
              >
                {acceptingId === item.id ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.acceptBtnText}>Aceptar</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        )}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          !shouldPoll ? (
            <Text style={styles.emptyText}>Sin cotizaciones</Text>
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  serviceType: { fontSize: 20, fontWeight: 'bold' },
  badgeRow: { flexDirection: 'row' },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  desc: { padding: 16, fontSize: 15, color: '#555', backgroundColor: '#fff' },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    padding: 16,
    paddingBottom: 8,
    color: '#333',
  },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  quoteCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  quoteRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  quoteAmount: { fontSize: 22, fontWeight: 'bold', color: '#1a73e8' },
  quoteTime: { fontSize: 14, color: '#666' },
  quoteOperator: { fontSize: 13, color: '#555', marginBottom: 4 },
  quoteNote: {
    fontSize: 13,
    color: '#888',
    fontStyle: 'italic',
    marginBottom: 8,
  },
  acceptBtn: {
    backgroundColor: '#4caf50',
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  acceptBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  payBtn: {
    backgroundColor: '#1a73e8',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 12,
  },
  pollingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  pollingText: { fontSize: 14, color: '#666' },
  emptyText: {
    fontSize: 15,
    color: '#999',
    textAlign: 'center',
    marginTop: 24,
  },
});
