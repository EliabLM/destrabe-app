// react-native-reusables: diálogo de confirmación, en lugar de `Alert.alert`.
import * as React from 'react';
import { Modal, View } from 'react-native';
import { Button } from './button';
import { Text } from './text';

interface AlertDialogProps {
  visible: boolean;
  title: string;
  description?: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  /** `destructive` solo para eliminar; `default` para llevar a otra pantalla. */
  confirmVariant?: React.ComponentProps<typeof Button>['variant'];
  /** Sin él es un aviso de un solo botón. */
  onCancel?: () => void;
  cancelLabel?: string;
  /** Confirmando: no se puede repetir ni cancelar. */
  loading?: boolean;
}

export function AlertDialog({
  visible,
  title,
  description,
  confirmLabel,
  onConfirm,
  confirmVariant = 'asfalto',
  onCancel,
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
        if (!loading) (onCancel ?? onConfirm)();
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
