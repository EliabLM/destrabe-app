import * as React from 'react';
import { View } from 'react-native';
import { formatDate } from '../lib/format';
import { serviceTypeLabel } from '../lib/status';
import type { ServiceItem } from '../stores/servicesStore';
import { StatusBadge } from './ui/status-badge';
import { Text } from './ui/text';

export function ServiceHeading({ service }: { service: ServiceItem }) {
  const title = [
    serviceTypeLabel(service.type),
    service.createdAt && formatDate(service.createdAt).replace(' · ', ' '),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View className="flex-row items-center gap-3">
      <Text role="heading" className="flex-1 font-heading-semibold text-h3">
        {title}
      </Text>
      <StatusBadge status={service.status} />
    </View>
  );
}
