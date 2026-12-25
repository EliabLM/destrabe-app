import * as React from 'react';
import { View } from 'react-native';
import { formatCop } from '../lib/format';
import { Text } from './ui/text';

export function AmountRow({
  label,
  amount,
}: {
  label: string;
  amount: number;
}) {
  return (
    <View className="flex-row justify-between gap-3">
      <Text className="text-body-sm text-muted-foreground">{label}</Text>
      <Text className="font-semibold text-body-sm">{formatCop(amount)}</Text>
    </View>
  );
}
