import React from 'react';
import { ScrollView } from 'react-native';
import { CircleAlert } from 'lucide-react-native';
import {
  NO_SHOW_DEFAULT_ARRIVAL_MINUTES,
  NO_SHOW_MARGIN_MINUTES,
} from '@destrabe/shared';
import type { NoShowReport } from '../lib/apiOperatorServices';
import { formatTime } from '../lib/format';
import { supportNumber } from '../lib/support';
import { SupportButton } from './SupportButton';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { EmptyState } from './ui/empty-state';
import { Text } from './ui/text';

function reason({ arrivalMinutes, reportableFrom }: NoShowReport) {
  const arrival =
    arrivalMinutes === null
      ? `${NO_SHOW_DEFAULT_ARRIVAL_MINUTES} minutos, porque su cotización no indicaba cuántos,`
      : `los ${arrivalMinutes} minutos que indicó`;
  return `No llegó a tiempo: pasaron ${arrival} más ${NO_SHOW_MARGIN_MINUTES} de margen (desde las ${formatTime(reportableFrom)}).`;
}

interface NoShowNoticeProps {
  serviceId: string;
  report: NoShowReport;
  onClose: () => void;
}

export function NoShowNotice({
  serviceId,
  report,
  onClose,
}: NoShowNoticeProps) {
  return (
    <ScrollView contentContainerClassName="gap-3.5 p-4">
      <EmptyState
        icon={CircleAlert}
        tone="warning"
        title="El cliente reportó que usted no llegó"
        description="El servicio quedó cancelado y al cliente le devolvemos la reserva. Ya no ve sus datos."
      />
      <Card>
        <Text className="font-semibold text-overline uppercase text-muted-foreground">
          Motivo
        </Text>
        <Text>{reason(report)}</Text>
      </Card>
      {supportNumber() && (
        <>
          <Alert title="¿Fue un error?">
            Escríbanos por WhatsApp y cuéntenos qué pasó. Lo revisamos.
          </Alert>
          <SupportButton serviceId={serviceId} />
        </>
      )}
      <Button onPress={onClose}>
        <Text>Ver servicios cercanos</Text>
      </Button>
    </ScrollView>
  );
}
