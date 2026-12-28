import * as React from 'react';
import { View } from 'react-native';
import { MAX_SERVICE_PHOTOS } from '@destrabe/shared';
import { Text } from '../ui/text';
import { PhotoAdder } from './PhotoAdder';
import { PhotoNotice } from './PhotoNotice';
import { PhotoThumb } from './PhotoThumb';

export interface LocalPhoto {
  id: string;
  uri: string;
}

interface PhotoPickerProps {
  photos: LocalPhoto[];
  disabled?: boolean;
  onAdd: (uris: string[]) => void;
  onRemove: (id: string) => void;
  onBusyChange?: (busy: boolean) => void;
}

export function PhotoPicker({
  photos,
  disabled,
  onAdd,
  onRemove,
  onBusyChange,
}: PhotoPickerProps) {
  return (
    <View className="gap-3">
      <View className="flex-row items-baseline justify-between">
        <Text className="font-semibold text-body-sm">
          Fotos{' '}
          <Text className="font-normal text-body-sm text-muted-foreground">
            (opcional)
          </Text>
        </Text>
        <Text className="text-body-sm text-muted-foreground">
          {photos.length} de {MAX_SERVICE_PHOTOS}
        </Text>
      </View>
      <PhotoNotice />
      {photos.length > 0 && (
        <View className="flex-row flex-wrap gap-3">
          {photos.map((photo, index) => (
            <PhotoThumb
              key={photo.id}
              number={index + 1}
              source={{ uri: photo.uri }}
              onRemove={disabled ? undefined : () => onRemove(photo.id)}
            />
          ))}
        </View>
      )}
      <PhotoAdder
        remaining={MAX_SERVICE_PHOTOS - photos.length}
        disabled={disabled}
        onAdd={onAdd}
        onBusyChange={onBusyChange}
      />
    </View>
  );
}
