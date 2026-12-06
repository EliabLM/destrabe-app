import React from 'react';
import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { authStore } from '../stores/authStore';

/** Hay sesión guardada pero no se pudo validar (sin red o servidor caído). */
export default function OfflineScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Sin conexión</Text>
      <Text style={styles.text}>
        No pudimos conectar con Destrabe. Tu sesión sigue guardada.
      </Text>
      <TouchableOpacity
        style={styles.button}
        onPress={() => void authStore.getState().hydrate()}
      >
        <Text style={styles.buttonText}>Reintentar</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.link}
        onPress={() => void authStore.getState().logout()}
      >
        <Text style={styles.linkText}>Cerrar sesión</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 24,
    justifyContent: 'center',
  },
  title: { fontSize: 28, fontWeight: 'bold', marginBottom: 8 },
  text: { fontSize: 16, color: '#666', marginBottom: 24 },
  button: {
    backgroundColor: '#1a73e8',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  link: { marginTop: 16, alignItems: 'center', padding: 8 },
  linkText: { color: '#1a73e8', fontSize: 16 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
