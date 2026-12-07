import * as React from 'react';
import { View } from 'react-native';
import {
  Clock,
  MapPin,
  Route,
  Wrench,
  type LucideIcon,
} from 'lucide-react-native';
import type { ServiceItem } from '../stores/servicesStore';
import { formatDate } from '../lib/format';
import { serviceTypeLabel } from '../lib/status';
import { Card } from './ui/card';
import { Icon } from './ui/icon';
import { StatusBadge } from './ui/status-badge';
import { Text } from './ui/text';

interface ServiceCardProps {
  service: Pick<
    ServiceItem,
    'type' | 'status' | 'originLat' | 'originLng' | 'description' | 'createdAt'
  >;
  onPress?: () => void;
  showLocation?: boolean;
  /** La descripción entera; en las listas se corta a dos líneas. */
  full?: boolean;
  /** Reemplaza a la fecha (p. ej. «Hace 2 min»). */
  when?: string;
  /** Pie de la tarjeta. Si trae botones, no pase `onPress`. */
  children?: React.ReactNode;
}

function Meta({ icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <Icon as={icon} size={16} className="text-muted-foreground" />
      <Text className="text-caption text-muted-foreground">{text}</Text>
    </View>
  );
}

export function ServiceCard({
  service,
  onPress,
  showLocation = true,
  full = false,
  when = service.createdAt ? formatDate(service.createdAt) : undefined,
  children,
}: ServiceCardProps) {
  return (
    <Card onPress={onPress}>
      <View className="flex-row items-center gap-2">
        <Icon as={service.type === 'BREAKDOWN' ? Wrench : Route} />
        <Text className="flex-1 font-heading-semibold text-h3">
          {serviceTypeLabel(service.type)}
        </Text>
        <StatusBadge status={service.status} />
      </View>
      {service.description ? (
        <Text
          numberOfLines={full ? undefined : 2}
          className="text-body-sm text-neutral-foreground"
        >
          {service.description}
        </Text>
      ) : null}
      {showLocation && (
        <Meta
          icon={MapPin}
          text={`${service.originLat.toFixed(4)}, ${service.originLng.toFixed(4)}`}
        />
      )}
      {when ? <Meta icon={Clock} text={when} /> : null}
      {children}
    </Card>
  );
}
