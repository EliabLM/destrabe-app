// react-native-reusables: Badge con las variantes de estado. Punto y texto,
// para no depender solo del color.
import * as React from 'react';
import { View } from 'react-native';
import { statusStyle, type StatusVariant } from '../../lib/status';
import { cn } from '../../lib/utils';
import { Text } from './text';

const VARIANTS: Record<
  StatusVariant,
  { box: string; dot: string; text: string }
> = {
  warning: {
    box: 'bg-warning',
    dot: 'bg-warning-foreground',
    text: 'text-warning-foreground',
  },
  info: {
    box: 'bg-info',
    dot: 'bg-info-foreground',
    text: 'text-info-foreground',
  },
  success: {
    box: 'bg-success',
    dot: 'bg-success-foreground',
    text: 'text-success-foreground',
  },
  neutral: {
    box: 'bg-neutral',
    dot: 'bg-neutral-foreground',
    text: 'text-neutral-foreground',
  },
  danger: {
    box: 'bg-danger',
    dot: 'bg-danger-foreground',
    text: 'text-danger-foreground',
  },
};

interface StatusBadgeProps {
  status: string;
  kind?: 'service' | 'payment';
}

export function StatusBadge({ status, kind = 'service' }: StatusBadgeProps) {
  const { label, variant } = statusStyle(kind, status);
  const colors = VARIANTS[variant];
  return (
    <View
      className={cn(
        'flex-row items-center gap-1.5 self-start rounded-full px-2.5 py-1',
        colors.box,
      )}
    >
      <View className={cn('size-2 rounded-full', colors.dot)} />
      <Text className={cn('font-semibold text-caption', colors.text)}>
        {label}
      </Text>
    </View>
  );
}
