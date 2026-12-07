import React, { useState } from 'react';
import {
  Text,
  TouchableOpacity,
  Alert,
  Linking,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { deleteAccount } from '../lib/apiMe';
import { toUserMessage } from '../lib/userMessage';
import { legalUrl } from '../lib/legal';
import { authStore } from '../stores/authStore';

function openLegal(slug: 'privacidad' | 'terminos') {
  const base = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
  void Linking.openURL(legalUrl(base, slug));
}

/** Cuenta (cliente y operador): textos legales y eliminar la cuenta (DCC-14). */
export default function AccountScreen() {
  const phone = authStore((s) => s.user?.phone);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = () => {
    Alert.alert(
      'Eliminar mi cuenta',
      'Se borrarán tu teléfono, tu nombre y tus ubicaciones y se cerrará tu sesión. Los servicios y pagos se conservan sin tus datos. No se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => void doDelete(),
        },
      ],
    );
  };

  const confirmLogout = () => {
    Alert.alert('Cerrar sesión', '¿Quieres cerrar tu sesión?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Cerrar sesión',
        onPress: () => void authStore.getState().logout(),
      },
    ]);
  };

  const doDelete = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      await authStore.getState().clearLocalSession();
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response
        ?.status;
      const msg =
        status === 409
          ? 'Tienes un servicio activo. Termínalo o cancélalo antes de eliminar tu cuenta.'
          : toUserMessage(err, 'No se pudo eliminar la cuenta.');
      Alert.alert('Error', msg);
      setDeleting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Cuenta</Text>
      {phone ? <Text style={styles.subtitle}>{phone}</Text> : null}

      <TouchableOpacity
        style={styles.row}
        onPress={() => openLegal('terminos')}
      >
        <Text style={styles.rowText}>Términos de uso</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.row}
        onPress={() => openLegal('privacidad')}
      >
        <Text style={styles.rowText}>Aviso de privacidad</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.row} onPress={confirmLogout}>
        <Text style={styles.rowText}>Cerrar sesión</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.danger}
        onPress={confirmDelete}
        disabled={deleting}
      >
        <Text style={styles.dangerText}>Eliminar mi cuenta</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', padding: 24 },
  title: { fontSize: 28, fontWeight: 'bold', marginBottom: 4 },
  subtitle: { fontSize: 16, color: '#666', marginBottom: 24 },
  row: { paddingVertical: 14, borderBottomWidth: 1, borderColor: '#eee' },
  rowText: { fontSize: 16, color: '#1a73e8' },
  danger: {
    marginTop: 32,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d32f2f',
  },
  dangerText: { color: '#d32f2f', fontSize: 16, fontWeight: '600' },
});
