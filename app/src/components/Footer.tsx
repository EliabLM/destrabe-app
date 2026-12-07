import * as React from 'react';
import { View } from 'react-native';

/** Acciones fijas al pie de la pantalla. */
export function Footer({ children }: { children: React.ReactNode }) {
  return (
    <View className="gap-2 border-t border-border bg-card p-4">{children}</View>
  );
}
