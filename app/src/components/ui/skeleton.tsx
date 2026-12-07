// react-native-reusables: bloques que ocupan el lugar de lo que está cargando.
import * as React from 'react';
import { View } from 'react-native';
import { cn } from '../../lib/utils';
import { Card } from './card';

export function Skeleton({ className }: { className?: string }) {
  return (
    <View className={cn('animate-pulse rounded-sm bg-secondary', className)} />
  );
}

/** La forma de una tarjeta de servicio mientras llega la lista. */
export function SkeletonCard() {
  return (
    <View accessible role="progressbar" accessibilityLabel="Cargando">
      <Card>
        <View className="flex-row items-center gap-2">
          <Skeleton className="size-6" />
          <Skeleton className="h-4 w-24" />
          <View className="flex-1" />
          <Skeleton className="h-7 w-20 rounded-full" />
        </View>
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-3/4" />
        <Skeleton className="h-3 w-2/5" />
      </Card>
    </View>
  );
}
