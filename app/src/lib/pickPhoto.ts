import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export const PHOTO_MAX_SIDE = 1600;
const JPEG_QUALITY = 0.8;

export type PickResult = { uris: string[] } | { denied: true };

interface Asset {
  uri: string;
  width: number;
  height: number;
}

async function reduce(asset: Asset): Promise<string> {
  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > PHOTO_MAX_SIDE) {
    context.resize(
      asset.width >= asset.height
        ? { width: PHOTO_MAX_SIDE }
        : { height: PHOTO_MAX_SIDE },
    );
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({
    compress: JPEG_QUALITY,
    format: SaveFormat.JPEG,
  });
  return saved.uri;
}

async function reduceAll(result: ImagePicker.ImagePickerResult) {
  if (result.canceled) return { uris: [] };
  const uris: string[] = [];
  for (const asset of result.assets) uris.push(await reduce(asset));
  return { uris };
}

export async function takePhoto(): Promise<PickResult> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return { denied: true };
  return reduceAll(
    await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 }),
  );
}

export async function chooseFromGallery(limit: number): Promise<PickResult> {
  return reduceAll(
    await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      allowsMultipleSelection: true,
      selectionLimit: limit,
    }),
  );
}
