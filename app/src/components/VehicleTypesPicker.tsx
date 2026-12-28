import * as React from 'react';
import { Pressable, View } from 'react-native';
import { Check, CircleAlert } from 'lucide-react-native';
import type { VehicleType } from '@destrabe/shared';
import { cn } from '../lib/utils';
import { sortedVehicleTypes, VEHICLE_OPTIONS } from '../lib/vehicle';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

interface VehicleTypesPickerProps {
  value: readonly VehicleType[];
  onValueChange: (value: VehicleType[]) => void;
  error?: string | null;
  disabled?: boolean;
}

export function VehicleTypesPicker({
  value,
  onValueChange,
  error,
  disabled = false,
}: VehicleTypesPickerProps) {
  const toggle = (type: VehicleType) =>
    onValueChange(
      sortedVehicleTypes(
        value.includes(type)
          ? value.filter((v) => v !== type)
          : [...value, type],
      ),
    );

  return (
    <View className="gap-2">
      <View className="overflow-hidden rounded-lg border border-border bg-card">
        {VEHICLE_OPTIONS.map((option, index) => {
          const checked = value.includes(option.value);
          return (
            <Pressable
              key={option.value}
              role="checkbox"
              accessibilityLabel={option.label}
              accessibilityState={{ checked, disabled }}
              disabled={disabled}
              onPress={() => toggle(option.value)}
              className={cn(
                'min-h-14 flex-row items-center gap-3 px-4 py-3 active:bg-muted',
                index > 0 && 'border-t border-border',
                disabled && 'opacity-50',
              )}
            >
              <View
                className={cn(
                  'size-6 items-center justify-center rounded-sm border-2 border-input bg-card',
                  error && 'border-destructive',
                  checked && 'border-asfalto bg-asfalto',
                )}
              >
                {checked && <Icon as={Check} size={16} className="text-card" />}
              </View>
              <Icon as={option.icon} className="text-muted-foreground" />
              <View className="flex-1">
                <Text>{option.label}</Text>
                {option.hint && (
                  <Text className="text-caption text-muted-foreground">
                    {option.hint}
                  </Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
      {error && (
        <View className="flex-row items-center gap-1.5">
          <Icon as={CircleAlert} size={16} className="text-danger-foreground" />
          <Text className="flex-1 font-medium text-caption text-danger-foreground">
            {error}
          </Text>
        </View>
      )}
    </View>
  );
}
