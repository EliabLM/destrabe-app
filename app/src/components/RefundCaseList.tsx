import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  Banknote,
  CircleAlert,
  CircleCheck,
  WifiOff,
} from 'lucide-react-native';
import {
  REFUND_DEADLINE_BUSINESS_DAYS,
  type AdminRefundCaseItem,
  type RefundCaseStatus,
} from '@destrabe/shared';
import { listAdminRefundCases } from '../lib/apiAdmin';
import { createServicesPager, type PagerState } from '../lib/servicesPager';
import { OFFLINE_MESSAGE } from '../lib/userMessage';
import { authStore } from '../stores/authStore';
import { RefundCaseCard } from './RefundCaseCard';
import { Alert } from './ui/alert';
import { EmptyState } from './ui/empty-state';
import { SkeletonCard } from './ui/skeleton';
import { Text } from './ui/text';
import { ToggleGroup } from './ui/toggle-group';

const identity = () => {
  const { user, token } = authStore.getState();
  return user && token ? `${user.id}:${token}` : null;
};

function useRefundCases(status: RefundCaseStatus, enabled: boolean) {
  const [page, setPage] = useState<PagerState<AdminRefundCaseItem> | null>(
    null,
  );
  const pager = useMemo(
    () =>
      createServicesPager(
        identity,
        (cursor) => listAdminRefundCases(status, cursor),
        setPage,
      ),
    [status],
  );
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      void pager.refresh();
      return () => pager.invalidate();
    }, [pager, enabled]),
  );
  return { ...(page ?? pager.state), pager };
}

function pendingLabel({
  initialized,
  items,
  nextCursor,
}: PagerState<AdminRefundCaseItem>): string {
  return initialized
    ? `Pendientes · ${items.length}${nextCursor ? '+' : ''}`
    : 'Pendientes';
}

export function RefundCaseList({
  onOpen,
}: {
  onOpen: (refundCase: AdminRefundCaseItem) => void;
}) {
  const [status, setStatus] = useState<RefundCaseStatus>('PENDING');
  const pending = useRefundCases('PENDING', true);
  const done = useRefundCases('DONE', status === 'DONE');
  const { items, initialized, loading, error, nextCursor, pager } =
    status === 'PENDING' ? pending : done;
  const offline = error === OFFLINE_MESSAGE;
  const more = () => void pager.loadMore();

  const content = () => {
    if (!initialized && error) {
      return (
        <EmptyState
          icon={offline ? WifiOff : CircleAlert}
          tone="danger"
          title="No pudimos cargar las devoluciones"
          description={
            offline ? 'Revise su internet e inténtelo de nuevo.' : error
          }
          actionLabel="Reintentar"
          actionVariant="outline"
          onAction={more}
        />
      );
    }
    if (!initialized) {
      return (
        <View className="gap-3 px-5">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </View>
      );
    }
    return (
      <FlatList
        testID="refund-cases"
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <RefundCaseCard item={item} onPress={() => onOpen(item)} />
        )}
        contentContainerClassName="grow gap-3 px-5 pb-5"
        onEndReached={() => {
          if (nextCursor && !loading && !error) more();
        }}
        onEndReachedThreshold={0.3}
        ListHeaderComponent={
          status === 'PENDING' && items.length > 0 ? (
            <Text className="font-medium text-caption text-muted-foreground">
              {`Las más antiguas primero. Plazo: ${REFUND_DEADLINE_BUSINESS_DAYS} días hábiles.`}
            </Text>
          ) : undefined
        }
        ListFooterComponent={
          error ? (
            <Alert variant="danger" actionLabel="Reintentar" onAction={more}>
              No pudimos cargar más devoluciones.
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
          status === 'PENDING' ? (
            <EmptyState
              icon={CircleCheck}
              tone="success"
              title="No hay devoluciones pendientes"
              description="Cuando haya una nueva, le llega un correo con el número del caso."
            />
          ) : (
            <EmptyState
              icon={Banknote}
              title="Todavía no hay devoluciones hechas"
              description="Las que marque como hechas quedan aquí."
            />
          )
        }
      />
    );
  };

  return (
    <View className="flex-1 gap-3">
      <View className="px-5">
        <ToggleGroup
          accessibilityLabel="Estado de las devoluciones"
          variant="outline"
          options={[
            { value: 'PENDING', label: pendingLabel(pending) },
            { value: 'DONE', label: 'Hechas' },
          ]}
          value={status}
          onValueChange={setStatus}
        />
      </View>
      {content()}
    </View>
  );
}
