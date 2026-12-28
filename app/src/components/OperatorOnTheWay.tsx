import * as React from 'react';
import { Linking, View } from 'react-native';
import { Banknote, Phone, User } from 'lucide-react-native';
import { formatCop } from '../lib/format';
import { formatMobile, mobileDigits } from '../lib/phone';
import type { ServiceItem } from '../stores/servicesStore';
import { OperatorPhoto } from './photos/OperatorPhoto';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Icon } from './ui/icon';
import { Strong } from './ui/strong';
import { Text } from './ui/text';

interface OperatorOnTheWayProps {
  operator: NonNullable<ServiceItem['operator']>;
  payment: NonNullable<ServiceItem['payment']>;
  estimatedMinutes?: number | null;
}

function realName(name: string | null | undefined): string | null {
  const trimmed = name?.trim();
  return !trimmed || /\d{7}/.test(trimmed) ? null : trimmed;
}

export function OperatorOnTheWay({
  operator,
  payment,
  estimatedMinutes,
}: OperatorOnTheWayProps) {
  const [callFailed, setCallFailed] = React.useState(false);
  const { phoneNumber, licensePlate, truckType } = operator;
  const name = realName(operator.name);
  const vehicle = [truckType, licensePlate && `Placa ${licensePlate}`]
    .filter(Boolean)
    .join(' · ');
  const contact = [
    phoneNumber && formatMobile(mobileDigits(phoneNumber)),
    estimatedMinutes && `Llega en ~${estimatedMinutes} min`,
  ]
    .filter(Boolean)
    .join(' · ');

  const call = async () => {
    setCallFailed(false);
    try {
      await Linking.openURL(`tel:${phoneNumber}`);
    } catch {
      setCallFailed(true);
    }
  };

  return (
    <>
      <Card>
        {operator.id && operator.hasPhoto ? (
          <OperatorPhoto
            operatorId={operator.id}
            version={operator.photoVersion}
            className="aspect-[4/3] w-full"
          />
        ) : null}
        <View className="flex-row items-center gap-3">
          <View className="size-11 items-center justify-center rounded-full bg-secondary">
            <Icon as={User} size={22} />
          </View>
          <View className="flex-1">
            <Text className="font-heading-semibold text-h3">
              {name ?? 'Operador de grúa'}
            </Text>
            <Text className="text-body-sm text-muted-foreground">
              {vehicle}
            </Text>
            {contact !== '' && (
              <Text className="text-body-sm text-muted-foreground">
                {contact}
              </Text>
            )}
          </View>
        </View>
        {callFailed && (
          <Alert variant="danger">
            No pudimos abrir el teléfono. Marque el número que aparece arriba.
          </Alert>
        )}
        {phoneNumber && (
          <Button variant="asfalto" onPress={() => void call()}>
            <Icon as={Phone} className="text-card" />
            <Text>
              Llamar {name ? `a ${name.split(' ')[0]}` : 'al operador'}
            </Text>
          </Button>
        )}
      </Card>
      <Alert variant="warning" icon={Banknote}>
        Le paga al operador{' '}
        <Strong className="text-body-sm text-warning-foreground">
          {formatCop(payment.operatorAmount)}
        </Strong>
        , directo. La reserva de {formatCop(payment.commission)} ya está pagada.
      </Alert>
    </>
  );
}
