import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { CircleAlert, Inbox, Plus, WifiOff } from 'lucide-react-native';
import { ServiceCard } from '../../components/ServiceCard';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { EmptyState } from '../../components/ui/empty-state';
import { Icon } from '../../components/ui/icon';
import { SkeletonCard } from '../../components/ui/skeleton';
import { Text } from '../../components/ui/text';
import { listMyServices } from '../../lib/apiServices';
import { createServicesPager } from '../../lib/servicesPager';
import type { PagerState } from '../../lib/servicesPager';
import { usePolling } from '../../lib/usePolling';
import { OFFLINE_MESSAGE } from '../../lib/userMessage';
import { authStore } from '../../stores/authStore';
import type { ClientStackParamList } from '../../navigation/ClientStack';

type Nav = NativeStackNavigationProp<ClientStackParamList, 'ServicesList'>;

/** Cada cuánto se reintenta sin conexión. */
const OFFLINE_RETRY_MS = 5_000;

export default function ServicesListScreen() {
  const nav = useNavigation<Nav>();
  const authKey = authStore((state) =>
    state.user && state.token ? `${state.user.id}:${state.token}` : null,
  );
  const [snapshot, setSnapshot] = useState<{
    key: string | null;
    page: PagerState;
  } | null>(null);
  const pager = useMemo(
    () =>
      createServicesPager(
        () => {
          const state = authStore.getState();
          return state.user && state.token
            ? `${state.user.id}:${state.token}`
            : null;
        },
        listMyServices,
        (page) => setSnapshot({ key: authKey, page }),
      ),
    [authKey],
  );
  const page = snapshot?.key === authKey ? snapshot.page : pager.state;
  const { items: services, loading, error, initialized, nextCursor } = page;
  const offline = error === OFFLINE_MESSAGE;

  // A focus/identity change starts a fresh traversal. Unmount invalidates late responses.
  useFocusEffect(
    useCallback(() => {
      void pager.refresh();
      return () => pager.invalidate();
    }, [pager]),
  );

  usePolling(() => pager.loadMore({ quiet: true }), OFFLINE_RETRY_MS, offline);

  const newService = () => nav.navigate('NewService');
  const retry = () => void pager.loadMore();

  const content = () => {
    if (!initialized && error) {
      return (
        <EmptyState
          icon={offline ? WifiOff : CircleAlert}
          tone="danger"
          title={offline ? 'Sin conexión' : 'No pudimos cargar sus servicios'}
          description={
            offline ? 'Revise su internet e inténtelo de nuevo.' : error
          }
          actionLabel="Reintentar"
          onAction={retry}
        />
      );
    }
    if (!initialized) {
      return (
        <View className="gap-3 p-4">
          {[0, 1, 2, 3].map((n) => (
            <SkeletonCard key={n} />
          ))}
        </View>
      );
    }
    return (
      <FlatList
        data={services}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ServiceCard
            service={item}
            onPress={() =>
              nav.navigate('ServiceDetail', { serviceId: item.id })
            }
          />
        )}
        // El espacio de abajo es para que el botón no tape la última tarjeta.
        contentContainerClassName="grow gap-3 p-4 pb-24"
        onEndReached={() => {
          if (nextCursor && !loading && !error) void pager.loadMore();
        }}
        onEndReachedThreshold={0.3}
        ListFooterComponent={
          error ? (
            <Alert variant="danger" actionLabel="Reintentar" onAction={retry}>
              No pudimos cargar más servicios.
            </Alert>
          ) : loading ? (
            <SkeletonCard />
          ) : undefined
        }
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => void pager.refresh()}
          />
        }
        ListEmptyComponent={
          <EmptyState
            icon={Inbox}
            title="Aún no tiene servicios"
            description="Cuando pida una grúa, aquí verá su estado y las cotizaciones que reciba."
            actionLabel="Pedir mi primer servicio"
            onAction={newService}
          />
        }
      />
    );
  };

  return (
    <SafeAreaView
      edges={['bottom', 'left', 'right']}
      className="flex-1 bg-background"
    >
      {content()}
      {services.length > 0 && !error && (
        <Button
          size="lg"
          className="absolute bottom-7 right-5 shadow-dialog"
          onPress={newService}
        >
          <Icon as={Plus} />
          <Text>Nuevo servicio</Text>
        </Button>
      )}
    </SafeAreaView>
  );
}
