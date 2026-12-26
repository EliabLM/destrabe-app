import * as React from 'react';
import { Modal, View } from 'react-native';
import { Button } from './button';
import { Text } from './text';

interface AlertDialogProps {
  visible: boolean;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  confirmVariant?: React.ComponentProps<typeof Button>['variant'];
  onCancel?: () => void;
  onDismiss?: () => void;
  cancelLabel?: string;
  loading?: boolean;
}

export function AlertDialog({
  visible,
  title,
  description,
  children,
  confirmLabel,
  onConfirm,
  confirmVariant = 'asfalto',
  onCancel,
  onDismiss,
  cancelLabel = 'Cancelar',
  loading = false,
}: AlertDialogProps) {
  return (
    <Modal
      testID="alert-dialog"
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!loading) (onDismiss ?? onCancel ?? onConfirm)();
      }}
    >
      <View className="flex-1 justify-center bg-asfalto/55 p-6">
        <View
          accessibilityViewIsModal
          className="gap-3 rounded-xl bg-card p-6 shadow-dialog"
        >
          <Text role="heading" className="font-heading text-h2">
            {title}
          </Text>
          {description != null && (
            <Text className="text-neutral-foreground">{description}</Text>
          )}
          {children}
          <View className="mt-2 gap-2">
            <Button
              variant={confirmVariant}
              loading={loading}
              onPress={onConfirm}
            >
              <Text>{confirmLabel}</Text>
            </Button>
            {onCancel && (
              <Button variant="outline" disabled={loading} onPress={onCancel}>
                <Text>{cancelLabel}</Text>
              </Button>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}
