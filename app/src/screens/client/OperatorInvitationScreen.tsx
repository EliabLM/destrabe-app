import React, { useContext, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { HeaderHeightContext } from '@react-navigation/elements';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyRound } from 'lucide-react-native';
import { redeemOperatorInvitationSchema } from '@destrabe/shared';
import { Footer } from '../../components/Footer';
import { AlertDialog } from '../../components/ui/alert-dialog';
import { Button } from '../../components/ui/button';
import { Icon } from '../../components/ui/icon';
import { Input } from '../../components/ui/input';
import { Text } from '../../components/ui/text';
import { keyboardAvoidingBehavior } from '../../lib/keyboard';
import {
  redeemAndRefreshOperator,
  refreshOperatorFromServer,
} from '../../lib/operatorInvitation';

const SYNC_LABEL = 'Ya la canjeé: actualizar mi estado';
const IF_REDEEMED = `Si ya la canjeó, toque "${SYNC_LABEL}".`;

type Problem = { title: string; text: string };

type ApiError = { isAxiosError?: boolean; response?: { status?: number } };

function redeemProblem(err: unknown): Problem {
  const { isAxiosError, response } = err as ApiError & {
    response?: { data?: { code?: string } };
  };
  if (response?.data?.code === 'INVALID_INVITATION') {
    return {
      title: 'El código no sirve',
      text: 'Puede estar vencido, ya usado o ser de otro celular. Pida una invitación nueva.',
    };
  }
  if (response?.status === 429) {
    return {
      title: 'Demasiados intentos',
      text: 'Espere una hora antes de volver a intentarlo.',
    };
  }
  const advice =
    isAxiosError && !response
      ? 'Revise su internet e inténtelo de nuevo.'
      : 'Revise su invitación o vuelva a intentarlo.';
  return { title: 'No se pudo completar', text: `${advice} ${IF_REDEEMED}` };
}

function syncProblem(err: unknown): Problem {
  // Sin ser un fallo de la petición: el servidor respondió que sigue de cliente.
  if (!(err as ApiError).isAxiosError) {
    return {
      title: 'Su cuenta sigue como cliente',
      text: 'Si tiene un código sin usar, canjéelo.',
    };
  }
  return {
    title: 'Sin confirmación',
    text: 'No pudimos confirmar su estado. Inténtelo de nuevo cuando vuelva la conexión.',
  };
}

/** El token solo vive en memoria del componente, se limpia al salir o tras cualquier intento. */
export default function OperatorInvitationScreen() {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<'redeem' | 'sync' | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  // Corta un segundo toque que llegue antes de redibujar los botones.
  const sending = useRef(false);
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const navigation = useNavigation();
  useEffect(() => {
    const unsubscribe = navigation.addListener('blur', () => setToken(''));
    return () => {
      unsubscribe();
      setToken('');
    };
  }, [navigation]);

  const value = token.trim();
  const valid = redeemOperatorInvitationSchema.safeParse({
    token: value,
  }).success;

  /** Si sale bien, RootNavigator cambia de pantalla; el rol no se toca aquí. */
  const run = async (
    action: 'redeem' | 'sync',
    request: () => Promise<void>,
    explain: (err: unknown) => Problem,
  ) => {
    if (sending.current) return;
    sending.current = true;
    setToken('');
    setBusy(action);
    try {
      await request();
    } catch (err: unknown) {
      setProblem(explain(err));
    } finally {
      sending.current = false;
      setBusy(null);
    }
  };

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={keyboardAvoidingBehavior()}
        keyboardVerticalOffset={headerHeight}
      >
        <ScrollView
          contentContainerClassName="gap-4 p-5"
          keyboardShouldPersistTaps="handled"
        >
          <View className="size-[72px] items-center justify-center rounded-full bg-info">
            <Icon as={KeyRound} size={30} className="text-info-foreground" />
          </View>
          <Text role="heading" className="font-heading text-h1">
            ¿Tiene una invitación para ser operador?
          </Text>
          <Text className="text-neutral-foreground">
            Destrabe envía la invitación al celular con el que usted entró.
            Pegue aquí el código que recibió.
          </Text>
          <Input
            label="Código de invitación"
            placeholder="Pegue el código"
            value={token}
            onChangeText={setToken}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            disabled={busy !== null}
            help={
              valid
                ? 'Código completo. Ya puede canjearlo.'
                : 'Son 64 caracteres. Vence 24 horas después de enviado.'
            }
            error={
              value && !valid
                ? 'Revise el código: son 64 caracteres, solo números y letras de la a a la f.'
                : null
            }
          />
        </ScrollView>
        <Footer>
          <Button
            size="lg"
            loading={busy === 'redeem'}
            disabled={!valid || busy !== null}
            onPress={() =>
              void run(
                'redeem',
                () => redeemAndRefreshOperator(value),
                redeemProblem,
              )
            }
          >
            <Text>
              {busy === 'redeem' ? 'Canjeando…' : 'Canjear invitación'}
            </Text>
          </Button>
          <Button
            variant="ghost"
            loading={busy === 'sync'}
            disabled={busy !== null}
            onPress={() =>
              void run('sync', refreshOperatorFromServer, syncProblem)
            }
          >
            <Text>{SYNC_LABEL}</Text>
          </Button>
        </Footer>
      </KeyboardAvoidingView>

      <AlertDialog
        visible={problem !== null}
        title={problem?.title ?? ''}
        description={problem?.text}
        confirmLabel="Entendido"
        onConfirm={() => setProblem(null)}
      />
    </SafeAreaView>
  );
}
