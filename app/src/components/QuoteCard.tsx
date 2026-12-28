import * as React from 'react';
import { View } from 'react-native';
import {
  Clock,
  MessageSquare,
  Truck,
  type LucideIcon,
} from 'lucide-react-native';
import { formatCop } from '../lib/format';
import { AmountRow } from './AmountRow';
import { OperatorPhoto } from './photos/OperatorPhoto';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

interface QuoteCardProps {
  amount: number;
  amountNote?: string;
  reserve?: number;
  direct?: number;
  estimatedMinutes?: number | null;
  truckType?: string;
  operatorId?: string;
  hasPhoto?: boolean;
  photoVersion?: string | null;
  licensePlate?: string;
  note?: string | null;
  onAccept?: () => void;
  accepting?: boolean;
  disabled?: boolean;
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
  reserve,
  direct,
  estimatedMinutes,
  truckType,
  operatorId,
  hasPhoto,
  photoVersion,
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
      <View className="flex-row items-center gap-3">
        {operatorId && hasPhoto ? (
          <OperatorPhoto
            operatorId={operatorId}
            version={photoVersion}
            className="size-[72px]"
          />
        ) : null}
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
      {reserve !== undefined && <AmountRow label="Reserva" amount={reserve} />}
      {direct !== undefined && (
        <AmountRow label="Le paga al operador" amount={direct} />
      )}
      {note ? <Line icon={MessageSquare} text={note} /> : null}
      {onAccept && (
        <Button loading={accepting} disabled={disabled} onPress={onAccept}>
          <Text>{accepting ? 'Aceptando…' : 'Aceptar'}</Text>
        </Button>
      )}
    </Card>
  );
}
