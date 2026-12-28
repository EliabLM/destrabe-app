import * as React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Check, ImageOff, LocateFixed } from 'lucide-react-native';
import { cssInterop } from 'nativewind';
import MapboxGL from '../lib/useMapbox';
import { cn } from '../lib/utils';
import { Button } from './ui/button';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

const MapView = cssInterop(MapboxGL.MapView, { className: 'style' });

const PIN_TIP = { x: 0.5, y: 1 };

export type PointName = 'origin' | 'dest';
export type MapPoint = { lat: number; lng: number } | null;

const LETTER: Record<PointName, string> = { origin: 'A', dest: 'B' };
const LABEL: Record<PointName, string> = {
  origin: 'Recogida',
  dest: 'Destino',
};

export function PointBadge({
  point,
  size = 22,
}: {
  point: PointName;
  size?: number;
}) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2 }}
      className={cn(
        'items-center justify-center border-2 border-asfalto',
        point === 'origin' ? 'bg-asfalto' : 'bg-primary',
      )}
    >
      <Text
        className={cn(
          'font-bold text-caption',
          point === 'origin' ? 'text-card' : 'text-asfalto',
        )}
      >
        {LETTER[point]}
      </Text>
    </View>
  );
}

function Pin({ point }: { point: PointName }) {
  return (
    <View
      collapsable={false}
      className="size-[38px] items-center justify-center"
    >
      <View
        className={cn(
          'size-[27px] rotate-45 rounded-full rounded-br-none border-[3px] border-asfalto',
          point === 'origin' ? 'bg-asfalto' : 'bg-primary',
        )}
      />
      <Text
        className={cn(
          'absolute font-bold text-body-sm',
          point === 'origin' ? 'text-card' : 'text-asfalto',
        )}
      >
        {LETTER[point]}
      </Text>
    </View>
  );
}

export function PointSelector({
  selected,
  done,
  onSelect,
}: {
  selected: PointName;
  done: Record<PointName, boolean>;
  onSelect: (point: PointName) => void;
}) {
  return (
    <View
      role="radiogroup"
      accessibilityLabel="Punto a marcar"
      className="flex-row gap-1 rounded-md bg-secondary p-1"
    >
      {(['origin', 'dest'] as const).map((point) => {
        const active = point === selected;
        return (
          <Pressable
            key={point}
            role="radio"
            accessibilityLabel={LABEL[point]}
            accessibilityState={{ checked: active }}
            onPress={() => onSelect(point)}
            className={cn(
              'min-h-12 flex-1 flex-row items-center justify-center gap-2 rounded-sm',
              active && 'bg-card shadow-card',
            )}
          >
            <PointBadge point={point} />
            <Text
              className={cn(
                'font-semibold text-body-sm',
                active ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {LABEL[point]}
            </Text>
            {done[point] && (
              <Icon as={Check} size={16} className="text-success-foreground" />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

interface RouteMapPickerProps {
  origin: MapPoint;
  dest: MapPoint;
  center: { latitude: number; longitude: number };
  searching: boolean;
  hint: string | null;
  onPick: (lat: number, lng: number) => void;
  onDrag: (point: PointName, lat: number, lng: number) => void;
  onLocate: () => void;
}

export function RouteMapPicker({
  origin,
  dest,
  center,
  searching,
  hint,
  onPick,
  onDrag,
  onLocate,
}: RouteMapPickerProps) {
  const hasToken = Boolean(process.env.EXPO_PUBLIC_MAPBOX_TOKEN);

  if (!hasToken) {
    return (
      <View className="h-72 items-center justify-center gap-2 rounded-lg border border-border bg-muted p-6">
        <Icon as={ImageOff} size={24} className="text-muted-foreground" />
        <Text className="text-center text-body-sm">
          Mapa no disponible: falta EXPO_PUBLIC_MAPBOX_TOKEN.
        </Text>
        <Text className="text-center text-caption text-muted-foreground">
          Configure la variable en el archivo .env.
        </Text>
      </View>
    );
  }

  const apart =
    origin != null &&
    dest != null &&
    (Math.abs(origin.lat - dest.lat) > 0.0001 ||
      Math.abs(origin.lng - dest.lng) > 0.0001);
  const bounds =
    apart && origin && dest
      ? {
          ne: [Math.max(origin.lng, dest.lng), Math.max(origin.lat, dest.lat)],
          sw: [Math.min(origin.lng, dest.lng), Math.min(origin.lat, dest.lat)],
          paddingTop: 80,
          paddingBottom: 80,
          paddingLeft: 60,
          paddingRight: 60,
        }
      : null;

  const coordinates = (feature: GeoJSON.Feature) =>
    (feature.geometry as GeoJSON.Point).coordinates as [number, number];

  return (
    <View className="h-72 overflow-hidden rounded-lg border border-border bg-muted">
      <MapView
        className="flex-1"
        onPress={(feature: GeoJSON.Feature) => {
          const [lng, lat] = coordinates(feature);
          onPick(lat, lng);
        }}
      >
        {bounds ? (
          <MapboxGL.Camera bounds={bounds} animationDuration={0} />
        ) : (
          <MapboxGL.Camera
            zoomLevel={12}
            centerCoordinate={[center.longitude, center.latitude]}
          />
        )}
        {(['origin', 'dest'] as const).map((name) => {
          const point = name === 'origin' ? origin : dest;
          if (!point) return null;
          return (
            <MapboxGL.PointAnnotation
              key={name}
              id={`${name}-pin`}
              coordinate={[point.lng, point.lat]}
              anchor={PIN_TIP}
              draggable
              onDragEnd={(feature: GeoJSON.Feature) => {
                const [lng, lat] = coordinates(feature);
                onDrag(name, lat, lng);
              }}
            >
              <Pin point={name} />
            </MapboxGL.PointAnnotation>
          );
        })}
      </MapView>
      {searching ? (
        <View
          pointerEvents="none"
          className="absolute inset-0 items-center justify-center gap-2.5 bg-muted/80"
        >
          <ActivityIndicator size="large" className="text-asfalto" />
          <Text className="text-body-sm">Buscando su ubicación…</Text>
        </View>
      ) : (
        hint && (
          <View
            pointerEvents="none"
            className="absolute left-2.5 right-2.5 top-2.5 rounded-md bg-card px-3 py-2.5"
          >
            <Text className="text-body-sm">{hint}</Text>
          </View>
        )
      )}
      <Button
        variant="outline"
        size="icon"
        accessibilityLabel="Usar mi ubicación"
        className="absolute bottom-2.5 right-2.5"
        onPress={onLocate}
      >
        <Icon as={LocateFixed} />
      </Button>
    </View>
  );
}
