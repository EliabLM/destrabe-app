import * as React from 'react';
import { View } from 'react-native';
import { MAX_SERVICE_PHOTOS } from '@destrabe/shared';
import { photoSource } from '../../lib/apiPhotos';
import type { PendingPhoto } from '../../stores/pendingPhotosStore';
import { Alert } from '../ui/alert';
import { Card } from '../ui/card';
import { Text } from '../ui/text';
import { PhotoAdder } from './PhotoAdder';
import { PHOTO_NOTICE } from './PhotoNotice';
import { PhotoThumb } from './PhotoThumb';

const FIXED =
  'Quedan fijas mientras el servicio sigue. Si vuelve a recibir cotizaciones, podrá cambiarlas.';

interface ServicePhotosCardProps {
  serviceId: string;
  photos: { id: string }[];
  pending: PendingPhoto[];
  editable: boolean;
  showFixedNote: boolean;
  onAdd: (uris: string[]) => void;
  onRemove: (photoId: string) => void;
  onDiscard: (localId: string) => void;
  onRetry: () => void;
}

export function ServicePhotosCard({
  serviceId,
  photos,
  pending,
  editable,
  showFixedNote,
  onAdd,
  onRemove,
  onDiscard,
  onRetry,
}: ServicePhotosCardProps) {
  const total = photos.length + pending.length;
  const failed = pending.filter((photo) => photo.status === 'failed').length;
  return (
    <Card className="gap-3">
      <View className="flex-row items-baseline justify-between">
        <Text role="heading" className="font-heading-semibold text-h3">
          Fotos
        </Text>
        <Text className="text-body-sm text-muted-foreground">
          {total} de {MAX_SERVICE_PHOTOS}
        </Text>
      </View>
      {total > 0 && (
        <View className="flex-row flex-wrap gap-3">
          {photos.map((photo, index) => (
            <PhotoThumb
              key={photo.id}
              number={index + 1}
              source={photoSource(serviceId, photo.id)}
              onRemove={editable ? () => onRemove(photo.id) : undefined}
            />
          ))}
          {pending.map((photo, index) => (
            <PhotoThumb
              key={photo.id}
              number={photos.length + index + 1}
              source={{ uri: photo.uri }}
              status={photo.status}
              onRemove={
                editable && photo.status === 'failed'
                  ? () => onDiscard(photo.id)
                  : undefined
              }
            />
          ))}
        </View>
      )}
      {failed > 0 && editable && (
        <Alert variant="danger" actionLabel="Reintentar" onAction={onRetry}>
          {failed === 1
            ? '1 foto no se subió. La solicitud ya está enviada.'
            : `${failed} fotos no se subieron. La solicitud ya está enviada.`}
        </Alert>
      )}
      {editable && (
        <>
          <PhotoAdder
            remaining={MAX_SERVICE_PHOTOS - total}
            disabled={pending.some((photo) => photo.status === 'uploading')}
            onAdd={onAdd}
          />
          <Text className="text-body-sm text-muted-foreground">
            {PHOTO_NOTICE}
          </Text>
        </>
      )}
      {!editable && showFixedNote && (
        <Text className="text-body-sm text-muted-foreground">{FIXED}</Text>
      )}
    </Card>
  );
}
