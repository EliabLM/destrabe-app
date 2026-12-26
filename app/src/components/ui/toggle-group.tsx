import * as React from 'react';
import { Pressable, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { cn } from '../../lib/utils';
import { Icon } from './icon';
import { Text } from './text';

const VARIANTS = {
  default: {
    group: 'rounded-md bg-secondary p-1',
    option: 'min-h-12 flex-1 rounded-sm',
    selected: 'bg-card shadow-card',
    text: 'text-muted-foreground',
    selectedText: 'text-foreground',
  },
  strong: {
    group: 'rounded-md bg-secondary p-1',
    option: 'min-h-touch flex-1 rounded-sm',
    selected: 'bg-asfalto',
    text: 'text-foreground',
    selectedText: 'text-card',
  },
  outline: {
    group: '',
    option: 'min-h-touch rounded-md border-2 border-transparent px-3.5',
    selected: 'border-asfalto bg-card',
    text: 'text-foreground',
    selectedText: 'text-foreground',
  },
} as const;

interface ToggleGroupProps<T extends string> {
  accessibilityLabel: string;
  variant?: keyof typeof VARIANTS;
  options: readonly { value: T; label: string; icon?: LucideIcon }[];
  value: T;
  onValueChange: (value: T) => void;
}

export function ToggleGroup<T extends string>({
  accessibilityLabel,
  variant = 'default',
  options,
  value,
  onValueChange,
}: ToggleGroupProps<T>) {
  const styles = VARIANTS[variant];
  return (
    <View
      role="radiogroup"
      accessibilityLabel={accessibilityLabel}
      className={cn('flex-row gap-1', styles.group)}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const color = selected ? styles.selectedText : styles.text;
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
              'flex-row items-center justify-center gap-2',
              styles.option,
              selected && styles.selected,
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
