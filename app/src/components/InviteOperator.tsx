import React, { useContext, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { HeaderHeightContext } from '@react-navigation/elements';
import { Copy } from 'lucide-react-native';
import { isColombianMobile } from '@destrabe/shared';
import {
  issueOperatorInvitation,
  type IssuedInvitation,
} from '../lib/apiAdmin';
import { copyText } from '../lib/clipboard';
import { formatDayTime } from '../lib/format';
import { keyboardAvoidingBehavior } from '../lib/keyboard';
import { formatMobile, mobileDigits, toE164 } from '../lib/phone';
import { errorCode, nextStep } from '../lib/userMessage';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Icon } from './ui/icon';
import { Input } from './ui/input';
import { Text } from './ui/text';
import { Toast } from './ui/toast';

const MOBILE_LENGTH = 10;
const PHONE_ERROR =
  'Ingrese un número celular colombiano de 10 dígitos, por ejemplo 300 482 1937.';

function explain(err: unknown): string {
  return errorCode(err) === 'RATE_LIMITED'
    ? 'Llegó al límite de invitaciones en 24 horas. Inténtelo más tarde.'
    : nextStep(err);
}

function Issued({
  digits,
  invitation: { token, expiresAt },
  onAnother,
}: {
  digits: string;
  invitation: IssuedInvitation;
  onAnother: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const copy = async () => {
    const done = await copyText(token);
    setCopied(done);
    setCopyFailed(!done);
  };

  return (
    <View className="flex-1">
      <ScrollView contentContainerClassName="gap-3 px-5 pb-20">
        <Card>
          <Text role="heading" className="font-heading-semibold text-h3">
            {`Invitación para ${formatMobile(digits)}`}
          </Text>
          <Text selectable className="text-body-sm">
            {token}
          </Text>
          <Text className="font-medium text-caption text-muted-foreground">
            {`Sirve hasta el ${formatDayTime(expiresAt)}`}
          </Text>
          <Button onPress={() => void copy()}>
            <Icon as={Copy} size={18} className="text-primary-foreground" />
            <Text>Copiar código</Text>
          </Button>
        </Card>
        {copyFailed && (
          <Alert variant="danger">
            No pudimos copiarlo. Mantenga presionado el código para copiarlo.
          </Alert>
        )}
        <Alert variant="warning">
          Envíeselo usted al operador: Destrabe no se lo manda. Al salir de aquí
          no se vuelve a mostrar.
        </Alert>
        <Button variant="outline" onPress={onAnother}>
          <Text>Crear otra invitación</Text>
        </Button>
      </ScrollView>
      <Toast
        message={copied ? 'Código copiado.' : null}
        onDismiss={() => setCopied(false)}
      />
    </View>
  );
}

export function InviteOperator() {
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const [digits, setDigits] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [invitation, setInvitation] = useState<IssuedInvitation | null>(null);
  const sending = useRef(false);
  const valid = isColombianMobile(toE164(digits));

  const create = async () => {
    if (!valid || sending.current) return;
    sending.current = true;
    setSubmitting(true);
    setFailure(null);
    try {
      setInvitation(await issueOperatorInvitation(toE164(digits)));
    } catch (err: unknown) {
      setFailure(explain(err));
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  };

  if (invitation) {
    return (
      <Issued
        digits={digits}
        invitation={invitation}
        onAnother={() => {
          setInvitation(null);
          setDigits('');
        }}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={keyboardAvoidingBehavior()}
      keyboardVerticalOffset={headerHeight}
    >
      <ScrollView
        contentContainerClassName="gap-3 px-5 pb-5"
        keyboardShouldPersistTaps="handled"
      >
        <Text className="text-body-sm text-muted-foreground">
          Invite a un operador con su celular. Le damos un código que vence en
          24 horas para que usted se lo envíe.
        </Text>
        <Input
          label="Celular del operador"
          prefix="+57"
          value={formatMobile(digits)}
          onChangeText={(text) => {
            setDigits(mobileDigits(text));
            setFailure(null);
          }}
          error={digits.length === MOBILE_LENGTH && !valid ? PHONE_ERROR : null}
          keyboardType="phone-pad"
          disabled={submitting}
        />
        {failure && (
          <Alert variant="danger" title="No pudimos crear la invitación.">
            {failure}
          </Alert>
        )}
        <Button
          loading={submitting}
          disabled={!valid}
          onPress={() => void create()}
        >
          <Text>{submitting ? 'Creando…' : 'Crear invitación'}</Text>
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
