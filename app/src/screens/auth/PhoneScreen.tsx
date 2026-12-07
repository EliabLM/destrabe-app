import React, { useState } from 'react';
import { KeyboardAvoidingView, Linking, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { isAxiosError } from 'axios';
import { CircleAlert, Truck } from 'lucide-react-native';
import { isColombianMobile } from '@destrabe/shared';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Checkbox } from '../../components/ui/checkbox';
import { Icon } from '../../components/ui/icon';
import { Input } from '../../components/ui/input';
import { Text } from '../../components/ui/text';
import { otpSend } from '../../lib/apiAuth';
import { keyboardAvoidingBehavior } from '../../lib/keyboard';
import {
  canRequestOtp,
  legalUrl,
  TERMS_REQUIRED_MESSAGE,
} from '../../lib/legal';
import { formatMobile, mobileDigits, toE164 } from '../../lib/phone';
import { toUserMessage } from '../../lib/userMessage';
import type { AuthStackParamList } from '../../navigation/AuthStack';

type Nav = NativeStackNavigationProp<AuthStackParamList, 'Phone'>;

const PHONE_ERROR =
  'Ingrese un número celular colombiano de 10 dígitos, por ejemplo 300 482 1937.';
const SEND_ERROR =
  'No pudimos enviar el código ahora. Inténtelo en unos minutos.';

function openLegal(slug: 'privacidad' | 'terminos') {
  const base = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
  void Linking.openURL(legalUrl(base, slug));
}

function LegalLink({
  slug,
  children,
}: {
  slug: 'privacidad' | 'terminos';
  children: string;
}) {
  return (
    <Text
      role="link"
      className="font-semibold text-body-sm text-ring underline"
      onPress={() => openLegal(slug)}
    >
      {children}
    </Text>
  );
}

export default function PhoneScreen() {
  const nav = useNavigation<Nav>();
  const [digits, setDigits] = useState('');
  // DCC-14: nunca premarcada.
  const [accepted, setAccepted] = useState(false);
  // Qué falta ya se señaló; cada mensaje se quita solo al corregir su dato.
  const [checkPhone, setCheckPhone] = useState(false);
  const [checkTerms, setCheckTerms] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const validPhone = isColombianMobile(toE164(digits));
  const ready = validPhone && canRequestOtp(accepted);

  const handleSend = async () => {
    if (sending) return;
    if (!ready) {
      setCheckPhone(true);
      setCheckTerms(true);
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      await otpSend(toE164(digits));
      nav.navigate('Code', { phoneNumber: toE164(digits) });
    } catch (err: unknown) {
      // Una falla del servidor al enviar se dice como la dice el Design.
      const status = isAxiosError(err) ? err.response?.status : undefined;
      setSendError(
        status && status >= 500 ? SEND_ERROR : toUserMessage(err, SEND_ERROR),
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <StatusBar style="light" />
      <KeyboardAvoidingView
        className="flex-1"
        behavior={keyboardAvoidingBehavior()}
      >
        <ScrollView
          contentContainerClassName="grow"
          keyboardShouldPersistTaps="handled"
        >
          <SafeAreaView edges={['top']} className="bg-asfalto">
            <View className="gap-3 px-5 pb-6 pt-10">
              <View className="flex-row items-center gap-3">
                <View className="size-10 items-center justify-center rounded-md bg-primary">
                  <Icon
                    as={Truck}
                    size={24}
                    className="text-primary-foreground"
                  />
                </View>
                <Text className="font-heading text-h1 text-card">Destrabe</Text>
              </View>
              <Text className="text-secondary">
                Pida una grúa y reciba cotizaciones de operadores cercanos.
              </Text>
            </View>
          </SafeAreaView>

          <View className="gap-5 px-5 pt-7">
            <Input
              label="Número de celular"
              prefix="+57"
              help="Le enviaremos un código por SMS para entrar."
              error={checkPhone && !validPhone ? PHONE_ERROR : null}
              value={formatMobile(digits)}
              disabled={sending}
              onChangeText={(text) => {
                setDigits(mobileDigits(text));
                setSendError(null);
              }}
              onBlur={() => setCheckPhone(true)}
              onSubmitEditing={handleSend}
              returnKeyType="send"
              keyboardType="phone-pad"
              autoComplete="tel"
              autoFocus
            />

            <View className="gap-1.5">
              <Checkbox
                label="Acepto los términos de uso y el aviso de privacidad."
                checked={accepted}
                disabled={sending}
                invalid={checkTerms && !accepted}
                onCheckedChange={setAccepted}
              >
                Acepto los{' '}
                <LegalLink slug="terminos">términos de uso</LegalLink> y el{' '}
                <LegalLink slug="privacidad">aviso de privacidad</LegalLink>.
              </Checkbox>
              {checkTerms && !accepted && (
                <View
                  accessibilityLiveRegion="polite"
                  className="flex-row items-start gap-1.5"
                >
                  <Icon
                    as={CircleAlert}
                    size={16}
                    className="text-danger-foreground"
                  />
                  <Text className="flex-1 font-medium text-caption text-danger-foreground">
                    {TERMS_REQUIRED_MESSAGE}
                  </Text>
                </View>
              )}
            </View>

            {sendError && <Alert variant="danger">{sendError}</Alert>}
          </View>
        </ScrollView>

        <SafeAreaView edges={['bottom']}>
          <View className="px-5 py-4">
            <Button
              size="lg"
              disabled={!ready}
              loading={sending}
              onPress={handleSend}
            >
              <Text>{sending ? 'Enviando código…' : 'Enviar código'}</Text>
            </Button>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}
