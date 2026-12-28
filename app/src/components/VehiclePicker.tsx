import * as React from 'react';
import { Pressable, View } from 'react-native';
import { CircleAlert } from 'lucide-react-native';
import type { VehicleType } from '@destrabe/shared';
import { cn } from '../lib/utils';
import { VEHICLE_OPTIONS } from '../lib/vehicle';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

interface VehiclePickerProps {
  value: VehicleType | null;
  onValueChange: (value: VehicleType) => void;
  error?: string | null;
  disabled?: boolean;
}

export function VehiclePicker({
  value,
  onValueChange,
  error,
  disabled = false,
}: VehiclePickerProps) {
  return (
    <View className="gap-1.5">
      <Text className="font-semibold text-body-sm">Tipo de vehículo *</Text>
      <View
        role="radiogroup"
        accessibilityLabel="Tipo de vehículo"
        className="flex-row flex-wrap gap-2"
      >
        {VEHICLE_OPTIONS.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              role="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => onValueChange(option.value)}
              className={cn(
                'min-h-touch w-[48.5%] flex-row items-center gap-2 rounded-md border bg-card px-3 py-2',
                selected ? 'border-2 border-asfalto' : 'border-input',
                error && !selected && 'border-2 border-destructive',
              )}
            >
              <Icon as={option.icon} />
              <View className="flex-1">
                <Text className="font-semibold text-body-sm">
                  {option.label}
                </Text>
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
