import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Banknote, CircleAlert, Clock, WifiOff } from 'lucide-react-native';
import {
  REFUND_DEADLINE_BUSINESS_DAYS,
  type ClientRefundCaseItem,
} from '@destrabe/shared';
import { SupportButton } from '../components/SupportButton';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { EmptyState } from '../components/ui/empty-state';
import { Icon } from '../components/ui/icon';
import { SkeletonCard } from '../components/ui/skeleton';
import { StatusBadge } from '../components/ui/status-badge';
import { Text } from '../components/ui/text';
import { listRefundCases } from '../lib/apiRefunds';
import { formatCop, formatShortDay, formatTime } from '../lib/format';
import { createServicesPager, type PagerState } from '../lib/servicesPager';
import { REFUND_REASON, serviceTypeLabel } from '../lib/status';
import { OFFLINE_MESSAGE } from '../lib/userMessage';
import { authStore } from '../stores/authStore';

const on = (day: string) => (day === 'hoy' ? day : `el ${day}`);

function dates({
  status,
  closedAt,
  createdAt,
  dueDate,
}: ClientRefundCaseItem): string {
  if (status === 'DONE') {
    return closedAt ? `Devuelta ${on(formatShortDay(closedAt))}` : 'Devuelta';
  }
  return `Pedida ${on(formatShortDay(createdAt))} · a más tardar ${on(formatShortDay(dueDate))}`;
}

function serviceLine({ serviceType, serviceCreatedAt }: ClientRefundCaseItem) {
  const day = formatShortDay(serviceCreatedAt);
  const when = day === 'hoy' ? `hoy ${formatTime(serviceCreatedAt)}` : day;
  return `${serviceTypeLabel(serviceType)} · ${when}`;
}

function RefundItem({ item }: { item: ClientRefundCaseItem }) {
  return (
    <Card>
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text className="font-heading-black text-h2">
          {formatCop(item.amount)}
        </Text>
        <StatusBadge kind="refund" status={item.status} />
      </View>
      <Text className="text-body-sm text-neutral-foreground">
        {REFUND_REASON[item.reason]}
      </Text>
      <View className="flex-row items-center gap-1.5">
        <Icon as={Clock} size={16} className="text-muted-foreground" />
        <Text className="flex-1 text-caption text-muted-foreground">
          {dates(item)}
        </Text>
      </View>
      <Text className="font-medium text-caption text-muted-foreground">
        {serviceLine(item)}
      </Text>
    </Card>
  );
}

const identity = () => {
  const { user, token } = authStore.getState();
  return user && token ? `${user.id}:${token}` : null;
};

export default function RefundsScreen() {
  const [page, setPage] = useState<PagerState<ClientRefundCaseItem> | null>(
    null,
  );
  const pager = useMemo(
    () => createServicesPager(identity, listRefundCases, setPage),
    [],
  );
  useFocusEffect(
    useCallback(() => {
      void pager.refresh();
      return () => pager.invalidate();
    }, [pager]),
  );

  const { items, initialized, loading, error, nextCursor } =
    page ?? pager.state;
  const more = () => void pager.loadMore();
  const offline = error === OFFLINE_MESSAGE;

  return (
    <SafeAreaView
      edges={['bottom', 'left', 'right']}
      className="flex-1 bg-background"
    >
      {!initialized && error ? (
        <EmptyState
          icon={offline ? WifiOff : CircleAlert}
          tone="danger"
          title={
            offline ? 'Sin conexión' : 'No pudimos cargar sus devoluciones'
          }
          description={
            offline ? 'Revise su internet e inténtelo de nuevo.' : error
          }
          actionLabel="Reintentar"
          onAction={more}
        />
      ) : !initialized ? (
        <View className="gap-3 px-5 py-4">
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Banknote}
          title="No tiene devoluciones"
          description="Si cancelamos un servicio con devolución o un pago llega tarde, lo verá aquí."
        />
      ) : (
        <ScrollView contentContainerClassName="gap-3 px-5 py-4">
          <Text className="text-body-sm text-muted-foreground">
            Le devolvemos cada una en máximo {REFUND_DEADLINE_BUSINESS_DAYS}{' '}
            días hábiles. Destrabe lo llama para acordar a dónde enviarla.
          </Text>
          {items.map((item) => (
            <RefundItem key={item.id} item={item} />
          ))}
          {error && <Alert variant="danger">{error}</Alert>}
          {nextCursor && (
            <Button variant="outline" loading={loading} onPress={more}>
              <Text>Ver más</Text>
            </Button>
          )}
          <SupportButton />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
