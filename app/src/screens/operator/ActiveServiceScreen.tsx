import React, { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CircleAlert, Truck } from 'lucide-react-native';
import type { OperatorServiceItem } from '@destrabe/shared';
import { Alert } from '../../components/ui/alert';
import { AlertDialog } from '../../components/ui/alert-dialog';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { SkeletonCard } from '../../components/ui/skeleton';
import { StatusBadge } from '../../components/ui/status-badge';
import { Text } from '../../components/ui/text';
import { listActiveOperatorServices } from '../../lib/apiOperatorServices';
import { getService, updateServiceStatus } from '../../lib/apiServices';
import { formatCop } from '../../lib/format';
import { canCompleteService } from '../../lib/paymentFlow';
import { serviceTypeLabel } from '../../lib/status';
import { nextStep, toUserMessage } from '../../lib/userMessage';
import type { OperatorTabParamList } from '../../navigation/OperatorTabs';
import { useFeature } from '../../stores/featuresStore';
import type { ServiceItem } from '../../stores/servicesStore';

type Nav = BottomTabNavigationProp<OperatorTabParamList, 'Activo'>;

interface Active {
  service: OperatorServiceItem;
  /** Del detalle: la lista no trae la comisión ni lo que recibe. */
  payment: ServiceItem['payment'];
}

/** `null` si el operador no tiene un servicio activo. */
async function loadActive(): Promise<Active | null> {
  const service = (await listActiveOperatorServices())[0];
  if (!service) return null;
  const { payment } = await getService(service.id);
  return { service, payment };
}

const place = (
  address: string | null,
  lat: number | null,
  lng: number | null,
) =>
  address ??
  (lat != null && lng != null ? `${lat.toFixed(4)}, ${lng.toFixed(4)}` : null);

function Row({ label, values }: { label: string; values: (string | null)[] }) {
  return (
    <View className="gap-0.5 border-b border-border py-2.5">
      <Text className="text-caption text-muted-foreground">{label}</Text>
      {values.map((value) => value && <Text key={value}>{value}</Text>)}
    </View>
  );
}

export default function ActiveServiceScreen() {
  const nav = useNavigation<Nav>();
  const enabled = useFeature('serviciosOperador');
  const [active, setActive] = useState<Active | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailure, setLoadFailure] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [completeFailure, setCompleteFailure] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const fetchActive = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadFailure(null);
    setCompleteFailure(null);
    try {
      setActive(await loadActive());
    } catch (err: unknown) {
      setLoadFailure(toUserMessage(err));
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useFocusEffect(
    useCallback(() => {
      void fetchActive();
    }, [fetchActive]),
  );

  const handleComplete = async (id: string) => {
    setCompleting(true);
    setCompleteFailure(null);
    try {
      await updateServiceStatus(id, 'COMPLETED');
      setCompleted(true);
    } catch (err: unknown) {
      setCompleteFailure(nextStep(err));
    } finally {
      setCompleting(false);
    }
  };

  const content = () => {
    if (!enabled) {
      return (
        <EmptyState
          icon={Truck}
          title="La lista de servicios no está disponible todavía."
        />
      );
    }
    if (loading) {
      return (
        <View className="p-4">
          <SkeletonCard />
        </View>
      );
    }
    if (loadFailure) {
      return (
        <EmptyState
          icon={CircleAlert}
          tone="danger"
          title="No pudimos cargar su servicio"
          description={loadFailure}
          actionLabel="Reintentar"
          onAction={() => void fetchActive()}
        />
      );
    }
    if (!active) {
      return (
        <EmptyState
          icon={Truck}
          title="No tiene un servicio activo"
          description="Cuando un cliente acepte su cotización, el servicio aparece aquí."
          actionLabel="Ver servicios cercanos"
          onAction={() => nav.navigate('Cercanos')}
        />
      );
    }

    const { service, payment } = active;
    const canComplete = canCompleteService(payment);
    return (
      <>
        <ScrollView contentContainerClassName="p-4">
          <Card className="gap-0">
            <StatusBadge status={service.status} />
            <Row
              label="Cliente"
              values={[service.client.name, service.client.phoneNumber]}
            />
            <Row label="Tipo" values={[serviceTypeLabel(service.type)]} />
            {service.description && (
              <Row label="Descripción" values={[service.description]} />
            )}
            <Row
              label="Origen"
              values={[
                place(
                  service.originAddress,
                  service.originLat,
                  service.originLng,
                ),
              ]}
            />
            {(service.destAddress || service.destLat != null) && (
              <Row
                label="Destino"
                values={[
                  place(service.destAddress, service.destLat, service.destLng),
                ]}
              />
            )}
            {payment ? (
              <View className="gap-1 pt-2.5">
                <StatusBadge status={payment.status} kind="payment" />
                <Text className="text-caption text-muted-foreground">
                  Usted recibe
                </Text>
                <Text className="font-heading text-amount">
                  {formatCop(payment.operatorAmount)}
                </Text>
                <Text className="text-caption text-muted-foreground">
                  {`Total para el cliente ${formatCop(payment.amount)} · Comisión ${formatCop(payment.commission)}`}
                </Text>
              </View>
            ) : (
              <Text className="pt-2.5">Sin pago</Text>
            )}
          </Card>
        </ScrollView>

        <View className="gap-2 p-4">
          {completeFailure && (
            <Alert variant="danger" title="No se completó el servicio.">
              {completeFailure}
            </Alert>
          )}
          <Button
            size="lg"
            loading={completing}
            disabled={!canComplete}
            onPress={() => void handleComplete(service.id)}
          >
            <Text>Marcar completado</Text>
          </Button>
          {!canComplete && (
            <Text className="text-center text-caption text-muted-foreground">
              Podrá completarlo cuando el pago esté confirmado.
            </Text>
          )}
        </View>
      </>
    );
  };

  return (
    <View className="flex-1 bg-background">
      {content()}
      <AlertDialog
        visible={completed}
        title="Servicio completado"
        description="Gracias por su trabajo. El servicio quedó cerrado."
        confirmLabel="Listo"
        onConfirm={() => {
          setCompleted(false);
          void fetchActive();
        }}
      />
    </View>
  );
}
