import React, { useState } from 'react';
import { LogOut } from 'lucide-react-native';
import { authStore } from '../stores/authStore';
import { AlertDialog } from './ui/alert-dialog';
import { Button } from './ui/button';
import { Icon } from './ui/icon';

export function LogoutButton() {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        accessibilityLabel="Cerrar sesión"
        onPress={() => setAsking(true)}
      >
        <Icon as={LogOut} />
      </Button>
      <AlertDialog
        visible={asking}
        title="¿Cerrar sesión?"
        description="Para volver a entrar le pediremos un código nuevo por SMS."
        confirmLabel="Cerrar sesión"
        onConfirm={() => {
          setAsking(false);
          void authStore.getState().logout();
        }}
        onCancel={() => setAsking(false)}
      />
    </>
  );
}
