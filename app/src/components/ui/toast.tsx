// Aviso breve (no existe en react-native-reusables): confirma sin bloquear.
import * as React from 'react';
import { View } from 'react-native';
import { CircleCheck } from 'lucide-react-native';
import { Icon } from './icon';
import { Text } from './text';

const DURATION_MS = 4000;

interface ToastProps {
  /** `null` lo oculta. */
  message: string | null;
  /** En negrita, antes del mensaje. */
  title?: string;
  onDismiss: () => void;
}

/** Va al final de la pantalla que lo usa: flota sobre ella. */
export function Toast({ message, title, onDismiss }: ToastProps) {
  const dismiss = React.useRef(onDismiss);
  dismiss.current = onDismiss;

  React.useEffect(() => {
    if (message == null) return;
    const timer = setTimeout(() => dismiss.current(), DURATION_MS);
    return () => clearTimeout(timer);
  }, [message]);

  if (message == null) return null;
  return (
    <View
      role="alert"
      accessibilityLiveRegion="polite"
      className="absolute inset-x-4 bottom-6 flex-row items-center gap-2.5 rounded-md bg-asfalto px-4 py-3.5 shadow-dialog"
    >
      <Icon as={CircleCheck} className="text-card" />
      <Text className="flex-1 font-medium text-card">
        {title && <Text className="font-semibold text-card">{title} </Text>}
        {message}
      </Text>
    </View>
  );
}
