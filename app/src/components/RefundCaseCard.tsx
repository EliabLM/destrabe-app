import * as React from 'react';
import { View } from 'react-native';
import { Clock } from 'lucide-react-native';
import type { AdminRefundCaseItem } from '@destrabe/shared';
import { formatShortDay, formatTime } from '../lib/format';
import {
  REFUND_REASON_SHORT,
  caseNumber,
  isOverdue,
  onDay,
  refundAmount,
  refundBadge,
} from '../lib/refundCase';
import { Card } from './ui/card';
import { Icon } from './ui/icon';
import { StatusBadge } from './ui/status-badge';
import { Text } from './ui/text';

function dates(item: AdminRefundCaseItem): string {
  const { createdAt, dueDate, status } = item;
  const requested =
    formatShortDay(createdAt) === 'hoy'
      ? `Pedida hoy ${formatTime(createdAt)}`
      : `Pedida ${onDay(createdAt)}`;
  if (status === 'DONE') return requested;
  return `${requested} · ${isOverdue(item) ? 'vencía' : 'vence'} ${onDay(dueDate)}`;
}

function outcome({ closedAt, note }: AdminRefundCaseItem): string {
  return [closedAt && `Hecha ${onDay(closedAt)}`, note && `Nota: ${note}`]
    .filter(Boolean)
    .join(' · ');
}

export function RefundCaseCard({
  item,
  onPress,
}: {
  item: AdminRefundCaseItem;
  onPress: () => void;
}) {
  return (
    <Card onPress={onPress}>
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text className="font-heading-semibold text-h3">
          {`Caso ${caseNumber(item.id)}`}
        </Text>
        <StatusBadge kind="refund" status={refundBadge(item)} />
      </View>
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text className="font-heading-black text-h2">{refundAmount(item)}</Text>
        <Text className="text-body-sm text-muted-foreground">
          {REFUND_REASON_SHORT[item.reason]}
        </Text>
      </View>
      <View className="flex-row items-center gap-1.5">
        <Icon as={Clock} size={16} className="text-muted-foreground" />
        <Text className="flex-1 text-caption text-muted-foreground">
          {dates(item)}
        </Text>
      </View>
      {item.status === 'DONE' && (
        <Text className="font-medium text-caption text-muted-foreground">
          {outcome(item)}
        </Text>
      )}
    </Card>
  );
}
