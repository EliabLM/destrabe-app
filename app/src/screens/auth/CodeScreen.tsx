import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { isAxiosError } from 'axios';
import { RefreshCw } from 'lucide-react-native';
import { UserRole } from '@destrabe/shared';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Icon } from '../../components/ui/icon';
import { Input } from '../../components/ui/input';
import { Text } from '../../components/ui/text';
import { otpSend, otpVerify } from '../../lib/apiAuth';
import { getMe } from '../../lib/apiMe';
import { keyboardAvoidingBehavior } from '../../lib/keyboard';
import { resendSecondsLeft } from '../../lib/otpResend';
import { secureStorage } from '../../lib/secureStorage';
import { displayMobile } from '../../lib/phone';
import { toUserMessage } from '../../lib/userMessage';
import { authStore } from '../../stores/authStore';
import type { AuthStackParamList } from '../../navigation/AuthStack';

type Props = NativeStackScreenProps<AuthStackParamList, 'Code'>;

/** Fallos que se arreglan con otro código: van bajo el campo y lo borran. */
const CODE_ERRORS = ['INVALID_OTP', 'OTP_EXPIRED', 'TOO_MANY_ATTEMPTS'];

/** `/api/me` falló tras verificar el código. */
class SessionCheckError extends Error {}

/** Segundos como `m:ss`. */
const minutesSeconds = (total: number) =>
  `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;

export default function CodeScreen({ route, navigation }: Props) {
  const { phoneNumber } = route.params;
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  // El código se envió desde PhoneScreen justo antes de llegar aquí.
  const [sentAt, setSentAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const secondsLeft = resendSecondsLeft(sentAt, now);
  const complete = code.length === 6;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const clearErrors = () => {
    setCodeError(null);
    setFailure(null);
  };

  const handleResend = async () => {
    setResending(true);
    clearErrors();
    try {
      await otpSend(phoneNumber);
      const t = Date.now();
      setSentAt(t);
      setNow(t);
      setCode('');
    } catch (err: unknown) {
      setFailure(toUserMessage(err, 'No pudimos enviar el código ahora.'));
    } finally {
      setResending(false);
    }
  };

  const handleVerify = async () => {
    if (!complete || verifying) return;
    setVerifying(true);
    clearErrors();
    try {
      const res = await otpVerify(phoneNumber, code);

      // Validar el token antes de guardarlo: si entra antes al estado,
      // RootStack desmonta esta pantalla y el aviso se pierde.
      const me = await getMe(res.token).catch(() => {
        throw new SessionCheckError();
      });
      const role = me.user.role as UserRole;
      // Primera vez: cliente sin perfil (sin servicios) que no la ha visto.
      const welcome =
        role === UserRole.CLIENT &&
        !me.clientProfile &&
        !(await secureStorage.wasWelcomed(me.user.id));
      await authStore
        .getState()
        .login(
          res.token,
          { id: me.user.id, phone: me.user.phoneNumber, role },
          { welcome },
        );
    } catch (err: unknown) {
      const apiCode = isAxiosError(err) ? err.response?.data?.code : undefined;
      if (CODE_ERRORS.includes(apiCode)) {
        setCodeError(toUserMessage(err));
        setCode('');
      } else {
        setFailure(
          err instanceof SessionCheckError
            ? 'No se pudo validar la sesión. Inténtelo de nuevo.'
            : toUserMessage(err),
        );
      }
    } finally {
      setVerifying(false);
    }
  };

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={keyboardAvoidingBehavior()}
      >
        <ScrollView
          contentContainerClassName="gap-5 px-5 pt-7"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-2">
            <Text role="heading" className="font-heading text-h1">
              Escriba el código
            </Text>
            <Text className="text-muted-foreground">
              Se lo enviamos por SMS al{' '}
              <Text className="font-semibold">
                {displayMobile(phoneNumber)}
              </Text>
              .
            </Text>
            <Pressable
              role="button"
              className="min-h-touch justify-center self-start"
              onPress={() => navigation.goBack()}
            >
              <Text className="font-semibold text-body-sm text-ring">
                Cambiar número
              </Text>
            </Pressable>
          </View>

          <Input
            label="Código de verificación"
            help="Son 6 dígitos. Vence en unos minutos."
            error={codeError}
            placeholder="······"
            value={code}
            disabled={verifying}
            onChangeText={(text) => {
              setCode(text.replace(/\D/g, '').slice(0, 6));
              clearErrors();
            }}
            onSubmitEditing={handleVerify}
            keyboardType="number-pad"
            autoComplete="sms-otp"
            textContentType="oneTimeCode"
            inputClassName="text-center font-heading text-h1 tracking-[8px]"
            autoFocus
          />

          {failure && <Alert variant="danger">{failure}</Alert>}
        </ScrollView>

        <View className="gap-2 px-5 py-4">
          <Button
            size="lg"
            disabled={!complete}
            loading={verifying}
            onPress={handleVerify}
          >
            <Text>{verifying ? 'Verificando…' : 'Verificar'}</Text>
          </Button>
          <Button
            variant="ghost"
            disabled={secondsLeft > 0 || verifying}
            loading={resending}
            onPress={handleResend}
          >
            <Icon as={RefreshCw} size={20} />
            <Text>
              {secondsLeft > 0
                ? `Reenviar código en ${minutesSeconds(secondsLeft)}`
                : 'Reenviar código'}
            </Text>
          </Button>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
