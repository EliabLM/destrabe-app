import * as React from 'react';
import { View } from 'react-native';
import {
  REFUND_DEADLINE_BUSINESS_DAYS,
  type ServiceRefundCase,
} from '@destrabe/shared';
import { formatCop, formatLongDay } from '../lib/format';
import { REFUND_REASON, isReserveRefund } from '../lib/status';
import { Card } from './ui/card';
import { StatusBadge } from './ui/status-badge';
import { Strong } from './ui/strong';
import { Text } from './ui/text';

export function RefundCard({ refundCase }: { refundCase: ServiceRefundCase }) {
  const { amount, closedAt, dueDate, reason, status } = refundCase;
  return (
    <Card>
      <Text
        role="heading"
        className="font-semibold text-overline uppercase text-muted-foreground"
      >
        {isReserveRefund(reason)
          ? 'Devolución de la reserva'
          : 'Devolución de un pago'}
      </Text>
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text className="font-heading-black text-display">
          {formatCop(amount)}
        </Text>
        <StatusBadge kind="refund" status={status} />
      </View>
      <Text className="text-caption text-muted-foreground">
        {REFUND_REASON[reason]}
      </Text>
      {status === 'DONE' ? (
        <Text className="text-body-sm text-neutral-foreground">
          {closedAt && (
            <>
              Devuelta el{' '}
              <Strong className="text-body-sm">
                {formatLongDay(closedAt, { weekday: false })}
              </Strong>
              .{' '}
            </>
          )}
          Si no la ve, revise su cuenta o billetera.
        </Text>
      ) : (
        <Text className="text-body-sm text-neutral-foreground">
          A más tardar el{' '}
          <Strong className="text-body-sm">{formatLongDay(dueDate)}</Strong> (
          {REFUND_DEADLINE_BUSINESS_DAYS} días hábiles). Destrabe lo llama para
          acordar a dónde enviarla.
        </Text>
      )}
    </Card>
  );
}
