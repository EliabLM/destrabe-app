import * as React from 'react';
import { cn } from '../../lib/utils';
import { Text } from './text';

export function Strong({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Text className={cn('font-semibold text-neutral-foreground', className)}>
      {children}
    </Text>
  );
}
