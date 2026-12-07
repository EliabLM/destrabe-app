import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Power } from 'lucide-react-native';
import { MapPicker } from '../../components/MapPicker';
import { Alert } from '../../components/ui/alert';
import { AlertDialog } from '../../components/ui/alert-dialog';
import { Card } from '../../components/ui/card';
import { Icon } from '../../components/ui/icon';
import { Switch } from '../../components/ui/switch';
import { Text } from '../../components/ui/text';
import { getMe } from '../../lib/apiMe';
import { updateLocation } from '../../lib/apiOnboarding';
import { availabilityRequest } from '../../lib/location';
import { toUserMessage } from '../../lib/userMessage';
import { cn } from '../../lib/utils';

type Point = { lat: number; lng: number } | null;

/** Disponibilidad del operador con la ubicación elegida en el mapa (GPS o pin). */
export default function AvailableToggleScreen() {
  const [available, setAvailable] = useState(false);
  const [position, setPosition] = useState<Point>(null);
  // Último punto que tiene el servidor: sirve para apagar sin GPS.
  const [saved, setSaved] = useState<Point>(null);
  const [reading, setReading] = useState(true);
  const [readFailed, setReadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [needsLocation, setNeedsLocation] = useState(false);

  const read = useCallback(async () => {
    setReading(true);
    setReadFailed(false);
    try {
      const { operatorProfile: profile } = await getMe();
      setAvailable(profile?.available ?? false);
      if (profile?.lastLatitude != null && profile.lastLongitude != null) {
        setSaved({ lat: profile.lastLatitude, lng: profile.lastLongitude });
      }
    } catch {
      setReadFailed(true);
    } finally {
      setReading(false);
    }
  }, []);

  useEffect(() => {
    void read();
  }, [read]);

  const apply = async (point: Point, value: boolean) => {
    const req = availabilityRequest(point, value);
    if (req.kind === 'needs-location') {
      setNeedsLocation(true);
      return;
    }
    setFailure(null);
    if (req.kind === 'local-only') {
      setAvailable(value);
      return;
    }
    setSaving(true);
    try {
      await updateLocation(req.payload);
      setAvailable(value);
    } catch (err: unknown) {
      setFailure(toUserMessage(err, 'No pudimos guardar su disponibilidad.'));
    } finally {
      setSaving(false);
    }
  };

  // Si ya está disponible y mueve el pin, el servidor recibe el punto nuevo.
  const handlePick = (lat: number, lng: number) => {
    setPosition({ lat, lng });
    if (available) void apply({ lat, lng }, true);
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-3.5 p-4"
    >
      <Card
        className={cn(
          'flex-row items-center gap-3',
          available && 'border-2 border-success-foreground',
        )}
      >
        <View
          className={cn(
            'size-12 items-center justify-center rounded-full',
            available ? 'bg-success' : 'bg-secondary',
          )}
        >
          <Icon
            as={Power}
            className={available ? 'text-success-foreground' : undefined}
          />
        </View>
        <View className="flex-1">
          <Text className="font-heading-semibold text-h3">
            {available ? 'Disponible' : 'No disponible'}
          </Text>
          <Text className="text-body-sm text-muted-foreground">
            {available
              ? 'Puede ver y cotizar servicios cercanos.'
              : 'No puede cotizar mientras esté así.'}
          </Text>
        </View>
        <Switch
          accessibilityLabel="Disponible"
          checked={available}
          loading={reading || saving}
          onCheckedChange={(value) => void apply(position ?? saved, value)}
        />
      </Card>

      {readFailed && (
        <Alert
          variant="danger"
          actionLabel="Reintentar"
          onAction={() => void read()}
        >
          No pudimos consultar su disponibilidad.
        </Alert>
      )}
      {failure && <Alert variant="danger">{failure}</Alert>}

      <MapPicker
        label="Su ubicación"
        hint="Mueva el pin si su posición no es la correcta."
        latitude={position?.lat ?? null}
        longitude={position?.lng ?? null}
        onPick={handlePick}
      />

      <AlertDialog
        visible={needsLocation}
        title="Falta su ubicación"
        description="Marque su ubicación en el mapa antes de ponerse disponible."
        confirmLabel="Entendido"
        onConfirm={() => setNeedsLocation(false)}
      />
    </ScrollView>
  );
}
