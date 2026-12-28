import * as React from 'react';
import { Linking, View } from 'react-native';
import { Camera, ImagePlus } from 'lucide-react-native';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { Text } from '../ui/text';
import {
  chooseFromGallery,
  takePhoto,
  type PickResult,
} from '../../lib/pickPhoto';

const DENIED =
  'Destrabe no tiene permiso para usar la cámara. Puede enviar la solicitud sin fotos, o activarlo en Ajustes › Destrabe › Cámara.';
const FAILED = 'No pudimos preparar la foto. Inténtelo de nuevo.';

interface PhotoAdderProps {
  remaining: number;
  deniedMessage?: string;
  disabled?: boolean;
  onAdd: (uris: string[]) => void;
  onBusyChange?: (busy: boolean) => void;
}

export function PhotoAdder({
  remaining,
  deniedMessage = DENIED,
  disabled,
  onAdd,
  onBusyChange,
}: PhotoAdderProps) {
  const [denied, setDenied] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  if (remaining <= 0) return null;

  const run = async (pick: () => Promise<PickResult>) => {
    setBusy(true);
    setFailed(false);
    try {
      const result = await pick();
      if ('denied' in result) {
        setDenied(true);
      } else {
        setDenied(false);
        if (result.uris.length > 0) onAdd(result.uris.slice(0, remaining));
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const off = disabled || busy;
  return (
    <View className="gap-3">
      <View className="flex-row gap-3">
        <Button
          variant="outline"
          className="flex-1"
          disabled={off}
          onPress={() => void run(takePhoto)}
        >
          <Icon as={Camera} />
          <Text>Tomar foto</Text>
        </Button>
        <Button
          variant="outline"
          className="flex-1"
          disabled={off}
          onPress={() => void run(() => chooseFromGallery(remaining))}
        >
          <Icon as={ImagePlus} />
          <Text>Galería</Text>
        </Button>
      </View>
      {denied && (
        <Alert
          variant="neutral"
          actionLabel="Abrir Ajustes"
          onAction={() => void Linking.openSettings()}
        >
          {deniedMessage}
        </Alert>
      )}
      {failed && <Alert variant="danger">{FAILED}</Alert>}
    </View>
  );
}
