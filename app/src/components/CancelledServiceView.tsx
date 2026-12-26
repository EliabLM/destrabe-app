import * as React from 'react';
import { ScrollView } from 'react-native';
import { CircleAlert, CircleCheck, CircleX } from 'lucide-react-native';
import { CLIENT_REFUND_WINDOW_MINUTES } from '@destrabe/shared';
import { isReserveRefund } from '../lib/status';
import type { ServiceItem } from '../stores/servicesStore';
import { Footer } from './Footer';
import { ServiceHeading } from './ServiceHeading';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Text } from './ui/text';

interface CancelledServiceViewProps {
  service: ServiceItem;
  onNewService: () => void;
  children?: React.ReactNode;
}

function Outcome({ service }: { service: ServiceItem }) {
  const reserve = service.refundCases?.find((item) =>
    isReserveRefund(item.reason),
  );
  if (service.cancelledBy === 'OPERATOR') {
    const done = reserve?.status === 'DONE';
    return (
      <Alert
        variant={done ? 'neutral' : 'danger'}
        icon={done ? CircleX : CircleAlert}
        title="El operador canceló el servicio."
      >
        {done ? null : 'No va a llegar. Puede pedir otra grúa ahora.'}
      </Alert>
    );
  }
  if (service.noShowReport) {
    return (
      <Alert variant="neutral" icon={CircleCheck} title="Reporte recibido.">
        Cancelamos el servicio y Destrabe revisa lo que pasó.
      </Alert>
    );
  }
  return (
    <Alert variant="neutral" icon={CircleX} title="Canceló el servicio.">
      {reserve
        ? 'El operador ya no va en camino.'
        : `No hubo devolución porque pasaron más de ${CLIENT_REFUND_WINDOW_MINUTES} minutos desde el pago.`}
    </Alert>
  );
}

export function CancelledServiceView({
  service,
  onNewService,
  children,
}: CancelledServiceViewProps) {
  return (
    <>
      <ScrollView contentContainerClassName="gap-3 px-5 py-4">
        <ServiceHeading service={service} />
        <Outcome service={service} />
        {children}
      </ScrollView>
      <Footer>
        <Button size="lg" onPress={onNewService}>
          <Text>Pedir otra grúa</Text>
        </Button>
      </Footer>
    </>
  );
}
