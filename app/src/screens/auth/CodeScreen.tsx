import React, { useEffect, useState } from 'react';
import {
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { keyboardAvoidingBehavior } from '../../lib/keyboard';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { otpSend, otpVerify } from '../../lib/apiAuth';
import { toUserMessage } from '../../lib/userMessage';
import { resendSecondsLeft } from '../../lib/otpResend';
import { getMe } from '../../lib/apiMe';
import { authStore } from '../../stores/authStore';
import { UserRole } from '@destrabe/shared';
import { uiStore } from '../../stores/uiStore';
import type { AuthStackParamList } from '../../navigation/AuthStack';

type Props = NativeStackScreenProps<AuthStackParamList, 'Code'>;

/** `/api/me` falló tras verificar el código. */
class SessionCheckError extends Error {}

export default function CodeScreen({ route }: Props) {
  const { phoneNumber } = route.params;
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  // El código se envió desde PhoneScreen justo antes de llegar aquí.
  const [sentAt, setSentAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const secondsLeft = resendSecondsLeft(sentAt, now);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const handleResend = async () => {
    try {
      await uiStore
        .getState()
        .withLoading('otpSend', () => otpSend(phoneNumber));
      const t = Date.now();
      setSentAt(t);
      setNow(t);
      setCode('');
      setError(null);
    } catch (err: unknown) {
      Alert.alert('Error', toUserMessage(err, 'Error al enviar código'));
    }
  };

  const handleVerify = async () => {
    const trimmed = code.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setError('Ingresa el código de 6 dígitos');
      return;
    }

    setError(null);
    try {
      await uiStore.getState().withLoading('otpVerify', async () => {
        const res = await otpVerify(phoneNumber, trimmed);

        // Usar el Bearer para validar /api/me antes de persistir o navegar.
        authStore.getState().setAuthToken(res.token);
        try {
          const me = await getMe();
          await authStore.getState().login(res.token, {
            id: me.user.id,
            phone: me.user.phoneNumber,
            role: me.user.role as UserRole,
          });
        } catch {
          await authStore.getState().clearLocalSession();
          throw new SessionCheckError();
        }
      });
    } catch (err: unknown) {
      const msg =
        err instanceof SessionCheckError
          ? 'No se pudo validar la sesión. Inténtalo de nuevo.'
          : toUserMessage(err, 'Código inválido');
      Alert.alert('Error', msg);
      setCode('');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.inner}
        behavior={keyboardAvoidingBehavior(Platform.OS)}
      >
        <Text style={styles.title}>Código de verificación</Text>
        <Text style={styles.subtitle}>
          Ingresa el código de 6 dígitos enviado a {phoneNumber}
        </Text>

        <TextInput
          style={styles.input}
          placeholder="123456"
          value={code}
          onChangeText={(t) => {
            setCode(t);
            setError(null);
          }}
          keyboardType="number-pad"
          maxLength={6}
          autoFocus
        />

        {error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity
          style={styles.button}
          onPress={handleVerify}
          disabled={uiStore.getState().loading.has('otpVerify')}
        >
          <Text style={styles.buttonText}>Verificar</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.resend}
          onPress={handleResend}
          disabled={secondsLeft > 0}
        >
          <Text
            style={[styles.resendText, secondsLeft > 0 && styles.resendOff]}
          >
            {secondsLeft > 0
              ? `Reenviar código (${secondsLeft} s)`
              : 'Reenviar código'}
          </Text>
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
    fontSize: 24,
    textAlign: 'center',
    letterSpacing: 8,
    marginBottom: 12,
  },
  error: { color: '#d32f2f', marginBottom: 8 },
  button: {
    backgroundColor: '#1a73e8',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  resend: { marginTop: 16, alignItems: 'center', padding: 8 },
  resendText: { color: '#1a73e8', fontSize: 16 },
  resendOff: { color: '#999' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
