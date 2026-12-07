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
  /** Texto con enlaces en lugar de `label` (que queda para el lector). */
  children?: React.ReactNode;
}

export function Checkbox({
  label,
  checked,
  onCheckedChange,
  invalid = false,
  disabled = false,
  className,
  children,
}: CheckboxProps) {
  const toggle = () => onCheckedChange(!checked);
  const box = (
    <View
      className={cn(
        'size-6 items-center justify-center rounded-sm border-2 border-input bg-card',
        invalid && 'border-destructive',
        checked && 'border-asfalto bg-asfalto',
      )}
    >
      {checked && <Icon as={Check} size={16} className="text-card" />}
    </View>
  );
  const row = cn(
    'min-h-touch flex-row items-start gap-3',
    disabled && 'opacity-50',
    className,
  );
  const control = {
    role: 'checkbox',
    accessibilityLabel: label,
    accessibilityState: { checked, disabled },
    disabled,
    onPress: toggle,
  } as const;

  // Con enlaces, casilla y texto van aparte: el lector llega a cada enlace.
  if (children != null) {
    return (
      <View className={row}>
        <Pressable {...control} hitSlop={10}>
          {box}
        </Pressable>
        <Text
          className="flex-1 text-body-sm"
          onPress={disabled ? undefined : toggle}
          suppressHighlighting
        >
          {children}
        </Text>
      </View>
    );
  }

  return (
    <Pressable {...control} className={row}>
      {box}
      <Text className="flex-1 text-body-sm">{label}</Text>
    </Pressable>
  );
}
