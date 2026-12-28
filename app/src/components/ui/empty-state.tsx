import * as React from 'react';
import { View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { cn } from '../../lib/utils';
import { Button } from './button';
import { Icon } from './icon';
import { Text } from './text';

const TONES = {
  neutral: { box: 'bg-secondary', icon: 'text-foreground' },
  info: { box: 'bg-info', icon: 'text-info-foreground' },
  success: { box: 'bg-success', icon: 'text-success-foreground' },
  warning: { box: 'bg-warning', icon: 'text-warning-foreground' },
  danger: { box: 'bg-danger', icon: 'text-danger-foreground' },
} as const;

interface EmptyStateProps {
  icon: LucideIcon;
  tone?: keyof typeof TONES;
  title: string;
  description?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  actionVariant?: React.ComponentProps<typeof Button>['variant'];
}

export function EmptyState({
  icon,
  tone = 'neutral',
  title,
  description,
  actionLabel,
  onAction,
  actionVariant,
}: EmptyStateProps) {
  return (
    <View className="flex-1 items-center justify-center gap-3 p-6">
      <View
        className={cn(
          'size-[72px] items-center justify-center rounded-full',
          TONES[tone].box,
        )}
      >
        <Icon as={icon} size={32} className={TONES[tone].icon} />
      </View>
      <Text role="heading" className="text-center font-heading text-h2">
        {title}
      </Text>
      {description && (
        <Text className="max-w-xs text-center text-muted-foreground">
          {description}
        </Text>
      )}
      {actionLabel && (
        <Button variant={actionVariant} className="mt-2" onPress={onAction}>
          <Text>{actionLabel}</Text>
        </Button>
      )}
    </View>
  );
}
