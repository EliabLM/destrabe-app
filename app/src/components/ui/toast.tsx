import * as React from 'react';
import { View } from 'react-native';
import { CircleCheck } from 'lucide-react-native';
import { Icon } from './icon';
import { Text } from './text';

const DURATION_MS = 4000;

interface ToastProps {
  message: string | null;
  title?: string;
  onDismiss: () => void;
}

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
