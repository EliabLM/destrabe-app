import * as React from 'react';
import { View } from 'react-native';
import {
  Clock,
  MessageSquare,
  Truck,
  type LucideIcon,
} from 'lucide-react-native';
import { formatCop } from '../lib/format';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

interface QuoteCardProps {
  /** El importe a mostrar, ya decidido por la pantalla según el rol. */
  amount: number;
  /** Aclaración bajo el importe. */
  amountNote?: string;
  estimatedMinutes?: number | null;
  truckType?: string;
  licensePlate?: string;
  note?: string | null;
  /** Sin él no hay botón. */
  onAccept?: () => void;
  accepting?: boolean;
  disabled?: boolean;
  /** La cotización aceptada. */
  selected?: boolean;
}

function Line({ icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <View className="flex-row items-center gap-2">
      <Icon as={icon} size={16} className="text-muted-foreground" />
      <Text className="flex-1 text-body-sm text-neutral-foreground">
        {text}
      </Text>
    </View>
  );
}

export function QuoteCard({
  amount,
  amountNote,
  estimatedMinutes,
  truckType,
  licensePlate,
  note,
  onAccept,
  accepting = false,
  disabled = false,
  selected,
}: QuoteCardProps) {
  const vehicle = [truckType, licensePlate && `Placa ${licensePlate}`]
    .filter(Boolean)
    .join(' · ');
  return (
    <Card selected={selected}>
      <View className="flex-row items-center gap-2">
        <View className="flex-1">
          <Text className="font-heading-black text-[28px] leading-8">
            {formatCop(amount)}
          </Text>
          {amountNote && (
            <Text className="text-caption text-muted-foreground">
              {amountNote}
            </Text>
          )}
        </View>
        {estimatedMinutes ? (
          <View className="flex-row items-center gap-1.5 rounded-full bg-neutral px-2.5 py-1">
            <Icon as={Clock} size={16} className="text-neutral-foreground" />
            <Text className="font-semibold text-caption text-neutral-foreground">
              ~{estimatedMinutes} min
            </Text>
          </View>
        ) : null}
      </View>
      {vehicle ? <Line icon={Truck} text={vehicle} /> : null}
      {note ? <Line icon={MessageSquare} text={note} /> : null}
      {onAccept && (
        <Button loading={accepting} disabled={disabled} onPress={onAccept}>
          <Text>{accepting ? 'Aceptando…' : 'Aceptar'}</Text>
        </Button>
      )}
    </Card>
  );
}
