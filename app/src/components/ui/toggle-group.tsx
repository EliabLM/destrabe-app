// react-native-reusables: grupo de opciones con una sola elegida.
import * as React from 'react';
import { Pressable, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { cn } from '../../lib/utils';
import { Icon } from './icon';
import { Text } from './text';

interface ToggleGroupProps<T extends string> {
  accessibilityLabel: string;
  options: readonly { value: T; label: string; icon?: LucideIcon }[];
  value: T;
  onValueChange: (value: T) => void;
}

export function ToggleGroup<T extends string>({
  accessibilityLabel,
  options,
  value,
  onValueChange,
}: ToggleGroupProps<T>) {
  return (
    <View
      role="radiogroup"
      accessibilityLabel={accessibilityLabel}
      className="flex-row gap-1 rounded-md bg-secondary p-1"
    >
      {options.map((option) => {
        const selected = option.value === value;
        const color = selected ? 'text-foreground' : 'text-muted-foreground';
        return (
          <Pressable
            key={option.value}
            role="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected }}
            onPress={() => {
              if (!selected) onValueChange(option.value);
            }}
            className={cn(
              'min-h-12 flex-1 flex-row items-center justify-center gap-2 rounded-sm',
              selected && 'bg-card shadow-card',
            )}
          >
            {option.icon && <Icon as={option.icon} className={color} />}
            <Text className={cn('font-semibold text-body-sm', color)}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
