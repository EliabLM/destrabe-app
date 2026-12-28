import * as React from 'react';
import { ScrollView, View } from 'react-native';
import { Route } from 'lucide-react-native';
import { formatDistance, formatKm } from '../lib/format';
import { distanceKm } from '../lib/location';
import { cn } from '../lib/utils';
import type { ServiceItem } from '../stores/servicesStore';
import { ApproxRouteMap } from './ApproxRouteMap';
import { PointBadge, type PointName } from './RouteMapPicker';
import { ServiceCard } from './ServiceCard';
import { Button } from './ui/button';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

type Point = { lat: number; lng: number };

function DistancePanel({ meters, road }: { meters: number; road: boolean }) {
  return (
    <View
      className={cn(
        'flex-row items-start gap-3 rounded-md p-3.5',
        road ? 'bg-muted' : 'bg-warning',
      )}
    >
      <Icon
        as={Route}
        className={road ? 'text-foreground' : 'text-warning-foreground'}
      />
      <View className="flex-1 gap-0.5">
        <Text className="font-heading-semibold text-h3">
          {`${formatKm(meters)} ${road ? 'por carretera' : 'en línea recta'}`}
        </Text>
        <Text
          className={cn(
            'text-body-sm',
            road ? 'text-muted-foreground' : 'text-warning-foreground',
          )}
        >
          {road
            ? 'De la recogida al destino, con los puntos aproximados.'
            : 'Aproximada: no pudimos calcular la ruta. Por carretera suele ser más.'}
        </Text>
      </View>
    </View>
  );
}

function PointRow({
  point,
  title,
  detail,
}: {
  point: PointName;
  title: string;
  detail: string;
}) {
  return (
    <View className="flex-row items-start gap-3">
      <PointBadge point={point} size={28} />
      <View className="flex-1">
        <Text className="font-semibold text-body">{title}</Text>
        <Text className="text-body-sm text-muted-foreground">{detail}</Text>
      </View>
    </View>
  );
}

export function ServicePreview({
  service,
  from,
  onQuote,
}: {
  service: ServiceItem;
  from: Point | null;
  onQuote: () => void;
}) {
  const origin = { lat: service.originLat, lng: service.originLng };
  const dest =
    service.destLat != null && service.destLng != null
      ? { lat: service.destLat, lng: service.destLng }
      : null;
  const away = from
    ? `${formatDistance(
        distanceKm(
          { latitude: from.lat, longitude: from.lng },
          { latitude: origin.lat, longitude: origin.lng },
        ),
      )} de usted`
    : 'Punto aproximado';

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <ServiceCard service={service} showLocation={false} full when="" />
        <ApproxRouteMap origin={origin} dest={dest} />
        {dest && service.distanceMeters != null ? (
          <DistancePanel
            meters={service.distanceMeters}
            road={service.distanceKind === 'ROAD'}
          />
        ) : null}
        <View className="gap-3">
          <PointRow point="origin" title="Recogida" detail={away} />
          {dest ? (
            <PointRow point="dest" title="Destino" detail="Punto aproximado" />
          ) : (
            <PointRow
              point="dest"
              title="Sin destino"
              detail="Solicitud anterior al destino obligatorio"
            />
          )}
        </View>
        <Text className="text-body-sm text-muted-foreground">
          La ubicación exacta y los puntos de referencia aparecen cuando el
          cliente pague la reserva.
        </Text>
      </ScrollView>
      <View className="border-t border-border bg-card p-4">
        <Button size="lg" onPress={onQuote}>
          <Text>Cotizar</Text>
        </Button>
      </View>
    </View>
  );
}
