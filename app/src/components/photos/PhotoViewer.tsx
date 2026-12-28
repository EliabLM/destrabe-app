import * as React from 'react';
import {
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { photoSource } from '../../lib/apiPhotos';
import { Icon } from '../ui/icon';
import { Text } from '../ui/text';

interface PhotoViewerProps {
  serviceId: string;
  photos: { id: string }[];
  start: number | null;
  onClose: () => void;
}

function Page({
  serviceId,
  photoId,
  width,
}: {
  serviceId: string;
  photoId: string;
  width: number;
}) {
  const [failed, setFailed] = React.useState(false);
  return (
    <ScrollView
      style={{ width }}
      maximumZoomScale={4}
      minimumZoomScale={1}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      centerContent
      contentContainerStyle={{
        flexGrow: 1,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {failed ? (
        <Text className="px-6 text-center text-card">
          No pudimos cargar la foto.
        </Text>
      ) : (
        <Image
          testID="photo-full"
          source={photoSource(serviceId, photoId)}
          style={{ width, height: '100%' }}
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      )}
    </ScrollView>
  );
}

export function PhotoViewer({
  serviceId,
  photos,
  start,
  onClose,
}: PhotoViewerProps) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = React.useState(start ?? 0);
  React.useEffect(() => {
    if (start !== null) setIndex(start);
  }, [start]);

  const hint =
    Platform.OS === 'ios'
      ? photos.length > 1
        ? 'Pellizque para acercar. Deslice para ver la otra.'
        : 'Pellizque para acercar.'
      : photos.length > 1
        ? 'Deslice para ver la otra.'
        : null;

  return (
    <Modal
      visible={start !== null}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaView className="flex-1 bg-asfalto">
        <View className="flex-row items-center gap-3 px-4 py-3">
          <Pressable
            role="button"
            accessibilityLabel="Cerrar"
            hitSlop={8}
            onPress={onClose}
          >
            <Icon as={X} className="text-card" />
          </Pressable>
          <Text role="heading" className="font-semibold text-body text-card">
            Foto del cliente · {index + 1} de {photos.length}
          </Text>
        </View>
        <FlatList
          testID="photo-pages"
          data={photos}
          keyExtractor={(photo) => photo.id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={Math.min(start ?? 0, photos.length - 1)}
          getItemLayout={(_, i) => ({
            length: width,
            offset: width * i,
            index: i,
          })}
          onMomentumScrollEnd={(event) =>
            setIndex(
              Math.round(
                event.nativeEvent.contentOffset.x /
                  event.nativeEvent.layoutMeasurement.width,
              ),
            )
          }
          renderItem={({ item }) => (
            <Page serviceId={serviceId} photoId={item.id} width={width} />
          )}
        />
        {hint && (
          <Text className="px-6 pb-6 pt-3 text-center text-body-sm text-card">
            {hint}
          </Text>
        )}
      </SafeAreaView>
    </Modal>
  );
}
