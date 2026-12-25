import * as React from 'react';
import { View } from 'react-native';
import { formatCop } from '../lib/format';
import { AmountRow } from './AmountRow';
import { Text } from './ui/text';

interface OperatorAmountsProps {
  payment: { amount: number; commission: number; operatorAmount: number };
  note?: string;
}

export function OperatorAmounts({ payment, note }: OperatorAmountsProps) {
  return (
    <View className="gap-1.5 pt-2.5">
      <View className="flex-row items-center justify-between gap-3">
        <Text className="text-caption text-muted-foreground">
          Recibe del cliente
        </Text>
        <Text className="font-heading-black text-h1">
          {formatCop(payment.operatorAmount)}
        </Text>
      </View>
      <AmountRow label="Precio" amount={payment.amount} />
      <AmountRow label="Comisión" amount={payment.commission} />
      {note && (
        <Text className="pt-1 text-caption text-muted-foreground">{note}</Text>
      )}
    </View>
  );
}
