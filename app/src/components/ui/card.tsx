// react-native-reusables: tarjeta; con `onPress` es un botón.
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { cn } from '../../lib/utils';

interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  /** Borde grueso: la opción elegida. */
  selected?: boolean;
  className?: string;
}

export function Card({ children, onPress, selected, className }: CardProps) {
  const classes = cn(
    'gap-2.5 rounded-lg border border-border bg-card p-4 shadow-card',
    selected && 'border-2 border-asfalto',
    className,
  );
  return onPress ? (
    <Pressable
      role="button"
      onPress={onPress}
      className={cn(classes, 'active:bg-muted')}
    >
      {children}
    </Pressable>
  ) : (
    <View className={classes}>{children}</View>
  );
}
