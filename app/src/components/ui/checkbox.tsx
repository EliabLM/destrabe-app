// react-native-reusables: casilla. Toda la fila es el área táctil.
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { cn } from '../../lib/utils';
import { Icon } from './icon';
import { Text } from './text';

interface CheckboxProps {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Borde rojo: falta marcarla. */
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
}

export function Checkbox({
  label,
  checked,
  onCheckedChange,
  invalid = false,
  disabled = false,
  className,
}: CheckboxProps) {
  return (
    <Pressable
      role="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onCheckedChange(!checked)}
      className={cn(
        'min-h-touch flex-row items-start gap-3',
        disabled && 'opacity-50',
        className,
      )}
    >
      <View
        className={cn(
          'size-6 items-center justify-center rounded-sm border-2 border-input bg-card',
          invalid && 'border-destructive',
          checked && 'border-asfalto bg-asfalto',
        )}
      >
        {checked && <Icon as={Check} size={16} className="text-card" />}
      </View>
      <Text className="flex-1 text-body-sm">{label}</Text>
    </Pressable>
  );
}
