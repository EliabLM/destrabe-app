import * as React from 'react';
import { View } from 'react-native';
import {
  CircleCheck,
  Clock,
  Hourglass,
  Info,
  type LucideIcon,
} from 'lucide-react-native';
import { CLIENT_REFUND_WINDOW_MINUTES } from '@destrabe/shared';
import { formatTime, timeArticle } from '../lib/format';
import { formatCountdown } from '../lib/useCountdown';
import { Alert } from './ui/alert';
import { Card } from './ui/card';
import { Icon } from './ui/icon';
import { Skeleton } from './ui/skeleton';
import { Strong } from './ui/strong';
import { Text } from './ui/text';

function Term({
  icon,
  children,
}: {
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <View className="flex-row items-start gap-2">
      <Icon as={icon} size={18} className="mt-0.5 text-neutral-foreground" />
      <Text className="flex-1 text-body-sm text-neutral-foreground">
        {children}
      </Text>
    </View>
  );
}

interface CancellationTermsProps {
  reportableFrom: string | null;
  refundLeft: number | null;
  reportable: boolean;
  failed: boolean;
}

export function CancellationTerms({
  reportableFrom,
  refundLeft,
  reportable,
  failed,
}: CancellationTermsProps) {
  const from = reportableFrom
    ? `${timeArticle(reportableFrom)} ${formatTime(reportableFrom)}`
    : '';
  return (
    <Card>
      <Text
        role="heading"
        className="font-semibold text-overline uppercase text-muted-foreground"
      >
        Si necesita cancelar
      </Text>
      {!reportableFrom ? (
        failed ? (
          <Alert variant="warning">
            No pudimos consultar los plazos. Lo intentamos otra vez en unos
            segundos.
          </Alert>
        ) : (
          <>
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-full" />
          </>
        )
      ) : (
        <>
          {refundLeft ? (
            <Term icon={Clock}>
              Cancelar con devolución: quedan{' '}
              <Strong className="text-body-sm">
                {formatCountdown(refundLeft)}
              </Strong>
            </Term>
          ) : (
            <Term icon={Info}>
              Ya pasaron {CLIENT_REFUND_WINDOW_MINUTES} minutos desde el pago:
              si cancela,{' '}
              <Strong className="text-body-sm">no hay devolución</Strong>.
            </Term>
          )}
          {reportable ? (
            <Term icon={CircleCheck}>
              Desde {from} puede reportar que no llegó,{' '}
              <Strong className="text-body-sm">con devolución completa</Strong>.
            </Term>
          ) : (
            <Term icon={Hourglass}>
              Podrá reportar que no llegó desde {timeArticle(reportableFrom)}{' '}
              <Strong className="text-body-sm">
                {formatTime(reportableFrom)}
              </Strong>
            </Term>
          )}
        </>
      )}
      <Text className="text-caption text-muted-foreground">
        Si el operador cancela, le devolvemos la reserva completa.
      </Text>
    </Card>
  );
}
