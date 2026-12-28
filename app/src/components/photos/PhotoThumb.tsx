import * as React from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';
import { CircleAlert, X } from 'lucide-react-native';
import { Icon } from '../ui/icon';
import { Text } from '../ui/text';

export interface PhotoThumbProps {
  number: number;
  source: { uri: string; headers?: Record<string, string> };
  status?: 'uploading' | 'failed';
  onPress?: () => void;
  onRemove?: () => void;
}

export function PhotoThumb({
  number,
  source,
  status,
  onPress,
  onRemove,
}: PhotoThumbProps) {
  const body = (
    <View
      accessibilityLabel={`Foto ${number}`}
      className="size-[88px] overflow-hidden rounded-lg border border-border bg-muted"
    >
      <Image
        testID="photo-image"
        source={source}
        className="size-full"
        resizeMode="cover"
      />
      {status && (
        <View
          className={
            status === 'failed'
              ? 'absolute inset-0 items-center justify-center gap-1 bg-destructive/90'
              : 'absolute inset-0 items-center justify-center gap-1 bg-asfalto/70'
          }
        >
          {status === 'uploading' ? (
            <ActivityIndicator color="white" />
          ) : (
            <Icon as={CircleAlert} className="text-card" />
          )}
          <Text className="font-semibold text-caption text-card">
            {status === 'uploading' ? 'Subiendo' : 'No se subió'}
          </Text>
        </View>
      )}
    </View>
  );
  return (
    <View>
      {onPress ? (
        <Pressable
          role="button"
          accessibilityLabel={`Ampliar foto ${number}`}
          onPress={onPress}
        >
          {body}
        </Pressable>
      ) : (
        body
      )}
      {onRemove && (
        <Pressable
          role="button"
          accessibilityLabel={`Quitar foto ${number}`}
          hitSlop={8}
          onPress={onRemove}
          className="absolute right-1.5 top-1.5 size-8 items-center justify-center rounded-full bg-asfalto/85"
        >
          <Icon as={X} size={16} className="text-card" />
        </Pressable>
      )}
    </View>
  );
}
