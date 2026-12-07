// Hoja inferior (no existe en react-native-reusables): formularios cortos con
// el teclado abierto y el pulgar a mano.
import * as React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { keyboardAvoidingBehavior } from '../../lib/keyboard';
import { Text } from './text';

interface SheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** `false` mientras se envía: ni tocar fuera ni atrás la cierran. */
  dismissible?: boolean;
  children: React.ReactNode;
}

export function Sheet({
  visible,
  title,
  onClose,
  dismissible = true,
  children,
}: SheetProps) {
  const close = () => {
    if (dismissible) onClose();
  };
  return (
    <Modal
      testID="sheet"
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        behavior={keyboardAvoidingBehavior()}
        className="flex-1 justify-end bg-asfalto/55"
      >
        <Pressable
          role="button"
          accessibilityLabel="Cerrar"
          disabled={!dismissible}
          onPress={close}
          className="min-h-12 flex-1"
        />
        <View className="shrink rounded-t-xl bg-card shadow-sheet">
          <View className="mt-2 h-1.5 w-10 self-center rounded-full bg-border" />
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="gap-3.5 px-5 pb-7 pt-3"
          >
            <Text role="heading" className="font-heading text-h2">
              {title}
            </Text>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
