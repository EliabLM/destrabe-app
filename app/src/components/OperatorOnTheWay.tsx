import * as React from 'react';
import { Linking, View } from 'react-native';
import { Banknote, Phone, User } from 'lucide-react-native';
import { formatCop, formatDate } from '../lib/format';
import { formatMobile, mobileDigits } from '../lib/phone';
import { serviceTypeLabel } from '../lib/status';
import type { ServiceItem } from '../stores/servicesStore';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Icon } from './ui/icon';
import { StatusBadge } from './ui/status-badge';
import { Text } from './ui/text';

interface OperatorOnTheWayProps {
  service: ServiceItem;
  operator: NonNullable<ServiceItem['operator']>;
  payment: NonNullable<ServiceItem['payment']>;
  estimatedMinutes?: number | null;
}

const ROLE = 'Operador de grúa';

function realName(name: string | null | undefined): string | null {
  const trimmed = name?.trim();
  return !trimmed || /\d{7}/.test(trimmed) ? null : trimmed;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between gap-3">
      <Text className="text-body-sm text-muted-foreground">{label}</Text>
      <Text className="flex-1 text-right font-semibold text-body-sm">
        {value}
      </Text>
    </View>
  );
}

export function OperatorOnTheWay({
  service,
  operator,
  payment,
  estimatedMinutes,
}: OperatorOnTheWayProps) {
  const [callFailed, setCallFailed] = React.useState(false);
  const { phoneNumber, licensePlate, truckType } = operator;
  const name = realName(operator.name);
  const title = [
    serviceTypeLabel(service.type),
    service.createdAt && formatDate(service.createdAt).replace(' · ', ' '),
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
      <View className="flex-row items-center gap-3">
        <Text role="heading" className="flex-1 font-heading-semibold text-h3">
          {title}
        </Text>
        <StatusBadge status={service.status} />
      </View>
      <Alert variant="success" title="Reserva pagada.">
        El operador ya va en camino.
      </Alert>
      <Card>
        <View className="flex-row items-center gap-3">
          <View className="size-12 items-center justify-center rounded-full bg-secondary">
            <Icon as={User} size={24} />
          </View>
          <View className="flex-1">
            <Text className="font-heading-semibold text-h3">
              {name ?? ROLE}
            </Text>
            {name && (
              <Text className="text-body-sm text-muted-foreground">{ROLE}</Text>
            )}
          </View>
        </View>
        {phoneNumber && (
          <Row
            label="Teléfono"
            value={formatMobile(mobileDigits(phoneNumber))}
          />
        )}
        <Row label="Vehículo" value={truckType} />
        {licensePlate && <Row label="Placa" value={licensePlate} />}
        {estimatedMinutes ? (
          <Row label="Llega en" value={`~${estimatedMinutes} min`} />
        ) : null}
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
      <Card className="border-warning-border bg-warning">
        <View className="flex-row items-center gap-2">
          <Icon as={Banknote} className="text-warning-foreground" />
          <Text className="font-semibold text-overline uppercase text-warning-foreground">
            Le paga al operador, directo
          </Text>
        </View>
        <Text className="font-heading text-amount">
          {formatCop(payment.operatorAmount)}
        </Text>
        <Text className="text-body-sm text-neutral-foreground">
          {`Téngalo listo para cuando llegue. La reserva de ${formatCop(payment.commission)} ya está pagada.`}
        </Text>
      </Card>
    </>
  );
}
