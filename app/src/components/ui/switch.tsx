// react-native-reusables: interruptor, para estados que se aplican al momento.
import * as React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { cn } from '../../lib/utils';

interface SwitchProps {
  accessibilityLabel: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Guardando: muestra el indicador y no responde. */
  loading?: boolean;
}

export function Switch({
  accessibilityLabel,
  checked,
  onCheckedChange,
  disabled = false,
  loading = false,
}: SwitchProps) {
  const off = disabled || loading;
  return (
    <Pressable
      role="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked, disabled: off, busy: loading }}
      disabled={off}
      onPress={() => onCheckedChange(!checked)}
      className="min-h-touch justify-center"
    >
      {loading ? (
        <View className="w-14 items-center">
          <ActivityIndicator testID="switch-spinner" className="text-asfalto" />
        </View>
      ) : (
        <View
          className={cn(
            'h-8 w-14 justify-center rounded-full px-0.5',
            checked ? 'items-end bg-switch-on' : 'items-start bg-input',
            disabled && 'opacity-45',
          )}
        >
          <View className="size-7 rounded-full bg-card shadow-card" />
        </View>
      )}
    </Pressable>
  );
}
