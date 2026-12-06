import React, { useState } from 'react';
import { toUserMessage } from '../../lib/userMessage';
import {
  Text,
  TextInput,
  Switch,
  View,
  Linking,
  TouchableOpacity,
  Alert,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { keyboardAvoidingBehavior } from '../../lib/keyboard';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { otpSend } from '../../lib/apiAuth';
import {
  canRequestOtp,
  legalUrl,
  TERMS_REQUIRED_MESSAGE,
} from '../../lib/legal';
import { uiStore } from '../../stores/uiStore';
import type { AuthStackParamList } from '../../navigation/AuthStack';

type Nav = NativeStackNavigationProp<AuthStackParamList, 'Phone'>;

function openLegal(slug: 'privacidad' | 'terminos') {
  const base = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001';
  void Linking.openURL(legalUrl(base, slug));
}

export default function PhoneScreen() {
  const nav = useNavigation<Nav>();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  // DCC-14: nunca premarcada.
  const [accepted, setAccepted] = useState(false);

  const handleSend = async () => {
    // Basic E.164 validation
    const cleaned = phone.trim();
    if (!/^\+\d{6,15}$/.test(cleaned)) {
      setError('Teléfono debe estar en formato E.164 (ej. +573001234567)');
      return;
    }

    if (!canRequestOtp(accepted)) {
      setError(TERMS_REQUIRED_MESSAGE);
      return;
    }

    setError(null);
    try {
      await uiStore.getState().withLoading('otpSend', () => otpSend(cleaned));
      nav.navigate('Code', { phoneNumber: cleaned });
    } catch (err: unknown) {
      Alert.alert('Error', toUserMessage(err, 'Error al enviar código'));
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.inner}
        behavior={keyboardAvoidingBehavior(Platform.OS)}
      >
        <Text style={styles.title}>Ingresar</Text>
        <Text style={styles.subtitle}>Ingresa tu número de teléfono</Text>

        <TextInput
          style={styles.input}
          placeholder="+573001234567"
          value={phone}
          onChangeText={(t) => {
            setPhone(t);
            setError(null);
          }}
          keyboardType="phone-pad"
          autoComplete="tel"
          autoFocus
        />

        <View style={styles.terms}>
          <Switch
            value={accepted}
            onValueChange={(v) => {
              setAccepted(v);
              setError(null);
            }}
            accessibilityLabel="Acepto los términos de uso y el aviso de privacidad"
          />
          <Text style={styles.termsText}>
            Acepto los{' '}
            <Text style={styles.link} onPress={() => openLegal('terminos')}>
              términos de uso
            </Text>{' '}
            y el{' '}
            <Text style={styles.link} onPress={() => openLegal('privacidad')}>
              aviso de privacidad
            </Text>
            .
          </Text>
        </View>

        {error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity
          style={styles.button}
          onPress={handleSend}
          disabled={uiStore.getState().loading.has('otpSend')}
        >
          <Text style={styles.buttonText}>Enviar código</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  inner: { flex: 1, paddingHorizontal: 24, justifyContent: 'center' },
  title: { fontSize: 28, fontWeight: 'bold', marginBottom: 8 },
  subtitle: { fontSize: 16, color: '#666', marginBottom: 24 },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 14,
    fontSize: 18,
    marginBottom: 12,
  },
  terms: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  termsText: { flex: 1, marginLeft: 12, fontSize: 14, color: '#444' },
  link: { color: '#1a73e8', textDecorationLine: 'underline' },
  error: { color: '#d32f2f', marginBottom: 8 },
  button: {
    backgroundColor: '#1a73e8',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
