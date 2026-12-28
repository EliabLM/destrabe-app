import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { BackHandler, FlatList, View } from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { ArrowLeft, CircleAlert, Inbox, MapPin } from 'lucide-react-native';
import { MapPicker } from '../../components/MapPicker';
import { PhotoStrip } from '../../components/photos/PhotoStrip';
import { QuoteSheet } from '../../components/QuoteSheet';
import { ServiceCard } from '../../components/ServiceCard';
import { ServicePreview } from '../../components/ServicePreview';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { EmptyState } from '../../components/ui/empty-state';
import { Icon } from '../../components/ui/icon';
import { SkeletonCard } from '../../components/ui/skeleton';
import { Text } from '../../components/ui/text';
import { Toast } from '../../components/ui/toast';
import { getMe } from '../../lib/apiMe';
import { getNearbyServices } from '../../lib/apiServices';
import { vehicleTypeLabels } from '../../lib/vehicle';
import { operatorStore } from '../../stores/operatorStore';
import {
  formatAgo,
  formatDistance,
  routeDistanceLabel,
} from '../../lib/format';
import { distanceKm } from '../../lib/location';
import { quoteSuccessMessage, WITHDRAWN_MESSAGE } from '../../lib/quoteAmount';
import { quoteCountLabel } from '../../lib/quoteCount';
import { nextStep, toUserMessage } from '../../lib/userMessage';
import type { OperatorTabParamList } from '../../navigation/OperatorTabs';
import type { ServiceItem } from '../../stores/servicesStore';
import type { VehicleType } from '@destrabe/shared';

const RADIUS_KM = 5;
const POLL_MS = 10_000;

type Point = { lat: number; lng: number };
type Nav = BottomTabNavigationProp<OperatorTabParamList, 'Cercanos'>;

const pointKey = ({ lat, lng }: Point) => `${lat},${lng}`;

function carriedDescription(types: VehicleType[] | null) {
  const labels = types ? vehicleTypeLabels(types) : [];
  if (labels.length === 0) {
    return 'Le mostramos las solicitudes nuevas apenas aparezcan.';
  }
  const last = labels.at(-1)!;
  const rest = labels.slice(0, -1);
  return (
    <>
      Le llegan las de:{' '}
      {rest.map((label, i) => (
        <React.Fragment key={label}>
          <Text className="font-semibold">{label}</Text>
          {i < rest.length - 1 ? ', ' : ' y '}
        </React.Fragment>
      ))}
      <Text className="font-semibold">{last}</Text>, a {RADIUS_KM} km o menos.
    </>
  );
}

export default function NearbyServicesScreen() {
  const nav = useNavigation<Nav>();
  const { params } = useRoute<RouteProp<OperatorTabParamList, 'Cercanos'>>();
  const [origin, setOrigin] = useState<Point | null>(null);
  const [services, setServices] = useState<ServiceItem[] | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [selected, setSelected] = useState<ServiceItem | null>(null);
  const [preview, setPreview] = useState<ServiceItem | null>(null);
  const [sent, setSent] = useState<{ title: string; text: string } | null>(
    null,
  );
  const vehicleTypes = operatorStore((s) => s.vehicleTypes);
  const chosen = useRef('');
  const running = useRef(new Map<string, Promise<void>>());

  const withdrawn = params?.withdrawn;
  useEffect(() => {
    if (!withdrawn) return;
    setSent(WITHDRAWN_MESSAGE);
    nav.setParams({ withdrawn: undefined });
  }, [withdrawn, nav]);

  useLayoutEffect(() => {
    nav.setOptions({
      title: preview ? 'Solicitud' : 'Servicios cercanos',
      headerLeft: preview
        ? () => (
            <Button
              variant="ghost"
              size="icon"
              accessibilityLabel="Volver"
              onPress={() => setPreview(null)}
            >
              <Icon as={ArrowLeft} />
            </Button>
          )
        : undefined,
    });
  }, [nav, preview]);

  useFocusEffect(
    useCallback(() => {
      if (!preview) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setPreview(null);
        return true;
      });
      return () => sub.remove();
    }, [preview]),
  );

  const fetchNearby = useCallback(() => {
    if (!origin) return Promise.resolve();
    const key = pointKey(origin);
    const current = running.current.get(key);
    if (current) return current;
    const request = getNearbyServices(origin.lat, origin.lng, RADIUS_KM)
      .then(
        (data) => {
          if (key !== chosen.current) return;
          setServices(data);
          setFailure(null);
        },
        (err: unknown) => {
          if (key === chosen.current) setFailure(err);
        },
      )
      .finally(() => running.current.delete(key));
    running.current.set(key, request);
    return request;
  }, [origin]);

  const fetchAfterRunning = () => {
    if (!origin) return;
    const current = running.current.get(pointKey(origin)) ?? Promise.resolve();
    void current.then(fetchNearby);
  };

  useFocusEffect(
    useCallback(() => {
      getMe()
        .then(({ operatorProfile }) => {
          const types = operatorProfile?.vehicleTypes;
          if (types) operatorStore.setState({ vehicleTypes: types });
        })
        .catch(() => {});
    }, []),
  );

  const goToVehicles = () => {
    setSelected(null);
    setPreview(null);
    nav.navigate('Cuenta', { screen: 'VehicleTypes', initial: false });
  };

  useFocusEffect(
    useCallback(() => {
      void fetchNearby();
      const id = setInterval(fetchNearby, POLL_MS);
      return () => clearInterval(id);
    }, [fetchNearby]),
  );

  const retry = () => {
    setFailure(null);
    void fetchNearby();
  };

  const pick = (lat: number, lng: number) => {
    chosen.current = pointKey({ lat, lng });
    setServices(null);
    setFailure(null);
    setOrigin({ lat, lng });
  };

  const renderService = ({ item }: { item: ServiceItem }) => {
    const distance = formatDistance(
      distanceKm(
        { latitude: origin!.lat, longitude: origin!.lng },
        { latitude: item.originLat, longitude: item.originLng },
      ),
    );
    const summary = [
      distance,
      routeDistanceLabel(item),
      quoteCountLabel(item.quoteCount),
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <ServiceCard
        service={item}
        when={item.createdAt ? formatAgo(item.createdAt) : undefined}
      >
        <PhotoStrip serviceId={item.id} photos={item.photos ?? []} />
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 font-medium text-body-sm">{summary}</Text>
          <Button size="sm" onPress={() => setPreview(item)}>
            <Text>Cotizar</Text>
          </Button>
        </View>
      </ServiceCard>
    );
  };

  const emptyState = () => {
    if (!origin) {
      return (
        <EmptyState
          icon={MapPin}
          tone="info"
          title="Elija un punto en el mapa"
          description="Así buscamos los servicios cercanos a usted."
        />
      );
    }
    if (services) {
      return (
        <EmptyState
          icon={Inbox}
          title="No hay solicitudes cerca"
          description={carriedDescription(vehicleTypes)}
          actionLabel="Cambiar vehículos que carga"
          actionVariant="outline"
          onAction={goToVehicles}
        />
      );
    }
    if (failure) {
      return (
        <EmptyState
          icon={CircleAlert}
          tone="danger"
          title="No pudimos cargar los servicios"
          description={toUserMessage(failure)}
          actionLabel="Reintentar"
          onAction={retry}
        />
      );
    }
    return (
      <View className="gap-3">
        <SkeletonCard />
        <SkeletonCard />
      </View>
    );
  };

  const sheet = selected && (
    <QuoteSheet
      key={selected.id}
      service={selected}
      onClose={() => setSelected(null)}
      onSent={(replaced) => {
        setSelected(null);
        setPreview(null);
        setSent(quoteSuccessMessage(replaced));
        fetchAfterRunning();
      }}
      onGoToAvailability={() => {
        setSelected(null);
        setPreview(null);
        nav.navigate('Disponible');
      }}
      onGoToVehicles={goToVehicles}
    />
  );

  if (preview) {
    return (
      <View className="flex-1 bg-background">
        <ServicePreview
          service={preview}
          from={origin}
          onQuote={() => setSelected(preview)}
        />
        {sheet}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <FlatList
        data={origin ? (services ?? []) : []}
        renderItem={renderService}
        keyExtractor={(item) => item.id}
        contentContainerClassName="grow gap-3 p-4"
        ListHeaderComponent={
          <View className="gap-3">
            <Text className="text-body-sm text-muted-foreground">
              Solicitudes pendientes a 5 km o menos. Se actualiza cada 10
              segundos.
            </Text>
            <MapPicker
              label="Buscar desde"
              latitude={origin?.lat ?? null}
              longitude={origin?.lng ?? null}
              onPick={pick}
            />
            {failure && services ? (
              <Alert
                variant="danger"
                title="No se actualizó la lista."
                actionLabel="Reintentar"
                onAction={retry}
              >
                {nextStep(failure)}
              </Alert>
            ) : null}
          </View>
        }
        ListEmptyComponent={emptyState()}
      />

      {sheet}

      <Toast
        title={sent?.title}
        message={sent?.text ?? null}
        onDismiss={() => setSent(null)}
      />
    </View>
  );
}
