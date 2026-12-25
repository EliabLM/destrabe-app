import * as React from 'react';
import { View } from 'react-native';
import { Clock } from 'lucide-react-native';
import { PAYMENT_DEADLINE_MINUTES } from '@destrabe/shared';
import { formatTime } from '../lib/format';
import { formatCountdown } from '../lib/useCountdown';
import { cn } from '../lib/utils';
import { Card } from './ui/card';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

const DEADLINE_MS = PAYMENT_DEADLINE_MINUTES * 60_000;
const URGENT_MS = 2 * 60_000;

interface ReserveCountdownProps {
  dueAt: string;
  remaining: number;
  title?: string;
  urgentNote?: string;
  overNote?: string;
}

export function ReserveCountdown({
  dueAt,
  remaining,
  title = 'Tiempo para pagar la reserva',
  urgentNote,
  overNote,
}: ReserveCountdownProps) {
  const urgent = remaining < URGENT_MS;
  const tone = urgent && 'text-warning-foreground';
  const left = Math.min(100, (remaining / DEADLINE_MS) * 100);
  const time = formatTime(dueAt);
  return (
    <Card className={cn(urgent && 'border-warning-border bg-warning')}>
      <View className="flex-row items-center gap-2">
        <Icon as={Clock} className={cn(tone)} />
        <Text className={cn('font-semibold text-overline uppercase', tone)}>
          {title}
        </Text>
      </View>
      <Text
        role="timer"
        className={cn('font-heading-black text-countdown', tone)}
      >
        {formatCountdown(remaining)}
      </Text>
      <View className="h-1.5 overflow-hidden rounded-full bg-secondary">
        <View
          className={cn('h-full', urgent ? 'bg-warning-strong' : 'bg-asfalto')}
          style={{ width: `${left}%` }}
        />
      </View>
      <Text className="text-caption text-muted-foreground">
        {remaining === 0
          ? (overNote ?? `Venció a las ${time}`)
          : urgent
            ? (urgentNote ??
              `Vence a las ${time} Si vence, el operador queda libre.`)
            : `Vence a las ${time}`}
      </Text>
    </Card>
  );
}
