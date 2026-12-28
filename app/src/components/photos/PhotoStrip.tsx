import * as React from 'react';
import { View } from 'react-native';
import { Text } from '../ui/text';
import { PhotoThumb } from './PhotoThumb';
import { PhotoViewer } from './PhotoViewer';
import { photoSource } from '../../lib/apiPhotos';

interface PhotoStripProps {
  serviceId: string;
  photos: { id: string }[];
}

export function PhotoStrip({ serviceId, photos }: PhotoStripProps) {
  const [open, setOpen] = React.useState<number | null>(null);
  if (photos.length === 0) return null;
  return (
    <View className="gap-2">
      <Text className="font-semibold text-body-sm">Fotos del cliente</Text>
      <View className="flex-row flex-wrap gap-3">
        {photos.map((photo, index) => (
          <PhotoThumb
            key={photo.id}
            number={index + 1}
            source={photoSource(serviceId, photo.id)}
            onPress={() => setOpen(index)}
          />
        ))}
      </View>
      <Text className="text-caption text-muted-foreground">
        Toque una foto para ampliarla.
      </Text>
      <PhotoViewer
        serviceId={serviceId}
        photos={photos}
        start={open}
        onClose={() => setOpen(null)}
      />
    </View>
  );
}
