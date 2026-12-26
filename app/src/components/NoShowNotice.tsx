import React from 'react';
import { Linking, ScrollView } from 'react-native';
import { CircleAlert, ExternalLink, MessageSquare } from 'lucide-react-native';
import {
  NO_SHOW_DEFAULT_ARRIVAL_MINUTES,
  NO_SHOW_MARGIN_MINUTES,
} from '@destrabe/shared';
import type { NoShowReport } from '../lib/apiOperatorServices';
import { formatTime } from '../lib/format';
import { supportUrl } from '../lib/support';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { EmptyState } from './ui/empty-state';
import { Icon } from './ui/icon';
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
  const url = supportUrl(serviceId);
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
      {url && (
        <>
          <Alert title="¿Fue un error?">
            Escríbanos por WhatsApp y cuéntenos qué pasó. Lo revisamos.
          </Alert>
          <Button variant="outline" onPress={() => void Linking.openURL(url)}>
            <Icon as={MessageSquare} />
            <Text>Escribir a Destrabe</Text>
            <Icon as={ExternalLink} size={18} />
          </Button>
        </>
      )}
      <Button onPress={onClose}>
        <Text>Ver servicios cercanos</Text>
      </Button>
    </ScrollView>
  );
}
