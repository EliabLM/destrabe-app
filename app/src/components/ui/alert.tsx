import * as React from 'react';
import { View } from 'react-native';
import {
  CircleAlert,
  CircleCheck,
  Info,
  type LucideIcon,
} from 'lucide-react-native';
import { cn } from '../../lib/utils';
import { Button } from './button';
import { Icon } from './icon';
import { Text } from './text';

const VARIANTS = {
  info: { icon: Info, box: 'bg-info', text: 'text-info-foreground' },
  warning: { icon: Info, box: 'bg-warning', text: 'text-warning-foreground' },
  danger: {
    icon: CircleAlert,
    box: 'bg-danger',
    text: 'text-danger-foreground',
  },
  success: {
    icon: CircleCheck,
    box: 'bg-success',
    text: 'text-success-foreground',
  },
  neutral: { icon: Info, box: 'bg-muted', text: 'text-neutral-foreground' },
} as const;

interface AlertProps {
  variant?: keyof typeof VARIANTS;
  icon?: LucideIcon;
  title?: string;
  children: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}

export function Alert({
  variant = 'info',
  icon,
  title,
  children,
  actionLabel,
  onAction,
}: AlertProps) {
  const { icon: defaultIcon, box, text } = VARIANTS[variant];
  return (
    <View className={cn('flex-row items-start gap-2.5 rounded-md p-3.5', box)}>
      <Icon as={icon ?? defaultIcon} className={text} />
      <View className="flex-1 items-start gap-2">
        <Text role="alert" className={cn('text-body-sm', text)}>
          {title && (
            <Text className={cn('font-semibold text-body-sm', text)}>
              {title}{' '}
            </Text>
          )}
          {children}
        </Text>
        {actionLabel && (
          <Button
            size="sm"
            variant={variant === 'danger' ? 'destructive-outline' : 'outline'}
            onPress={onAction}
          >
            <Text>{actionLabel}</Text>
          </Button>
        )}
      </View>
    </View>
  );
}
