import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Camera, Trash2, Truck } from 'lucide-react-native';
import { OperatorPhoto } from '../../components/photos/OperatorPhoto';
import { PhotoAdder } from '../../components/photos/PhotoAdder';
import { Alert } from '../../components/ui/alert';
import { AlertDialog } from '../../components/ui/alert-dialog';
import { Button } from '../../components/ui/button';
import { Icon } from '../../components/ui/icon';
import { Text } from '../../components/ui/text';
import { getMe } from '../../lib/apiMe';
import { deleteOperatorPhoto, uploadOperatorPhoto } from '../../lib/apiPhotos';
import { usePhotoConfigState } from '../../lib/usePhotoConfig';

export const OPERATOR_PHOTO_INTRO =
  'Los clientes la ven en su cotización y en el servicio, para elegir y reconocer su grúa. Que sea de la grúa, no de usted, y que no se vea la placa.';
export const OPERATOR_PHOTO_DENIED =
  'Destrabe no tiene permiso para usar la cámara. Puede elegir una foto de la galería, o activarlo en Ajustes › Destrabe › Cámara.';

type Loaded = {
  operatorId: string;
  hasPhoto: boolean;
  version: string | null;
} | null;

export default function OperatorPhotoScreen() {
  const photoConfig = usePhotoConfigState();
  const [profile, setProfile] = useState<Loaded>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [changing, setChanging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(() => {
    setLoadFailed(false);
    getMe().then(
      ({ operatorProfile }) =>
        setProfile(
          operatorProfile
            ? {
                operatorId: operatorProfile.id,
                hasPhoto: Boolean(operatorProfile.hasPhoto),
                version: operatorProfile.photoVersion ?? null,
              }
            : null,
        ),
      () => setLoadFailed(true),
    );
  }, []);
  useEffect(load, [load]);

  const save = async (uris: string[]) => {
    const uri = uris[0];
    if (!uri || !profile) return;
    setFailure(null);
    setSaving(true);
    try {
      const { photoVersion } = await uploadOperatorPhoto(uri);
      setProfile({ ...profile, hasPhoto: true, version: photoVersion });
      setChanging(false);
    } catch {
      setFailure('No pudimos guardar la foto. Inténtelo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setConfirming(false);
    if (!profile) return;
    setFailure(null);
    setSaving(true);
    try {
      await deleteOperatorPhoto();
      setProfile({ ...profile, hasPhoto: false, version: null });
      setChanging(false);
    } catch {
      setFailure('No pudimos quitar la foto. Inténtelo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  if (loadFailed) {
    return (
      <View className="flex-1 bg-background p-4">
        <Alert variant="danger" actionLabel="Reintentar" onAction={load}>
          No pudimos cargar su perfil.
        </Alert>
      </View>
    );
  }
  if (photoConfig.status === 'failed') {
    return (
      <View className="flex-1 bg-background p-4">
        <Alert
          variant="danger"
          actionLabel="Reintentar"
          onAction={photoConfig.retry}
        >
          No pudimos revisar si hay fotos disponibles.
        </Alert>
      </View>
    );
  }
  if (photoConfig.status === 'unavailable') {
    return (
      <View className="flex-1 bg-background p-4">
        <Alert variant="neutral">
          Las fotos no están disponibles por ahora.
        </Alert>
      </View>
    );
  }
  if (!profile || photoConfig.status !== 'ready') {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <Text className="text-body-sm text-muted-foreground">
          {OPERATOR_PHOTO_INTRO}
        </Text>
        <Alert variant="warning">
          Opcional. Sin foto, su cotización se ve completa.
        </Alert>
        {profile.hasPhoto ? (
          <OperatorPhoto
            operatorId={profile.operatorId}
            version={profile.version}
            className="aspect-[3/2] w-full"
          />
        ) : (
          <View className="aspect-[3/2] w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border">
            <Icon as={Truck} size={36} className="text-muted-foreground" />
            <Text className="text-muted-foreground">Sin foto</Text>
          </View>
        )}
        {saving && <Text className="text-center">Guardando foto…</Text>}
        {failure && <Alert variant="danger">{failure}</Alert>}
        {profile.hasPhoto && (
          <View className="flex-row gap-3">
            <Button
              variant="outline"
              className="flex-1"
              disabled={saving}
              onPress={() => setChanging((open) => !open)}
            >
              <Icon as={Camera} />
              <Text>Cambiar</Text>
            </Button>
            <Button
              variant="destructive-outline"
              className="flex-1"
              disabled={saving}
              onPress={() => setConfirming(true)}
            >
              <Icon as={Trash2} className="text-danger-foreground" />
              <Text>Quitar</Text>
            </Button>
          </View>
        )}
        {(!profile.hasPhoto || changing) && (
          <PhotoAdder
            remaining={1}
            disabled={saving}
            deniedMessage={OPERATOR_PHOTO_DENIED}
            onAdd={(uris) => void save(uris)}
          />
        )}
      </ScrollView>
      <AlertDialog
        visible={confirming}
        title="¿Quitar la foto de la grúa?"
        description="Los clientes dejarán de verla en sus cotizaciones. La borramos de Destrabe."
        confirmLabel="Quitar foto"
        confirmVariant="destructive-outline"
        cancelLabel="Volver"
        onConfirm={() => void remove()}
        onCancel={() => setConfirming(false)}
      />
    </View>
  );
}
