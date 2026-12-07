// Selector de ubicación del Design. Mismas props que `LocationPicker` (más
// `hint`), para que cada pantalla cambie solo el import.
import * as React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { ImageOff, LocateFixed } from 'lucide-react-native';
import { cssInterop } from 'nativewind';
import MapboxGL from '../lib/useMapbox';
import { defaultCenter, initialPickerCenter } from '../lib/location';
import { useDeviceLocation } from '../lib/useDeviceLocation';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

const MapView = cssInterop(MapboxGL.MapView, { className: 'style' });

/** El pin se ancla por la punta, abajo y al centro. */
const PIN_TIP = { x: 0.5, y: 1 };

// Pin del Design armado con vistas y no con el icono: `PointAnnotation` lo
// dibuja como imagen y en Android un SVG puede salir en blanco.
function Pin() {
  return (
    // Mide la diagonal del cuadrado girado: la punta queda en el borde de abajo.
    <View
      collapsable={false}
      className="size-[38px] items-center justify-center"
    >
      <View className="size-[27px] rotate-45 items-center justify-center rounded-full rounded-br-none border-4 border-asfalto bg-card">
        <View className="size-2 rounded-full bg-asfalto" />
      </View>
    </View>
  );
}

interface MapPickerProps {
  latitude: number | null;
  longitude: number | null;
  onPick: (lat: number, lng: number) => void;
  label?: string;
  hint?: string;
  /** `false` no propone el GPS ni muestra su botón (p. ej. el destino). */
  useGps?: boolean;
  /** Dónde abre el mapa si aún no hay punto (por defecto, Cartagena). */
  fallbackCenter?: { latitude: number; longitude: number };
}

export function MapPicker({
  latitude,
  longitude,
  onPick,
  label,
  hint,
  useGps = true,
  fallbackCenter,
}: MapPickerProps) {
  const { location, loading, refresh } = useDeviceLocation(useGps);
  // La persona pidió volver al GPS: la respuesta reemplaza el punto elegido.
  const [asked, setAsked] = React.useState(false);
  const point =
    latitude != null && longitude != null ? { latitude, longitude } : null;

  React.useEffect(() => {
    if (location?.source === 'gps' && (!point || asked)) {
      setAsked(false);
      onPick(location.latitude, location.longitude);
    }
    // Solo reacciona a una lectura nueva del GPS.
  }, [location]);

  const pick = (feature: GeoJSON.Feature) => {
    const [lng, lat] = (feature.geometry as GeoJSON.Point).coordinates;
    setAsked(false);
    onPick(lat!, lng!);
  };

  const center = initialPickerCenter(point, fallbackCenter ?? defaultCenter());
  const searching = loading && !point;
  const hasToken = Boolean(process.env.EXPO_PUBLIC_MAPBOX_TOKEN);
  const noGps =
    useGps && !loading && location?.source === 'default' && (!point || asked);

  return (
    <View className="gap-1.5">
      {label && <Text className="font-semibold text-body-sm">{label}</Text>}
      {hint && (
        <Text className="text-caption text-muted-foreground">{hint}</Text>
      )}

      {!hasToken ? (
        <View className="h-56 items-center justify-center gap-2 rounded-lg border border-border bg-muted p-6">
          <Icon as={ImageOff} size={24} className="text-muted-foreground" />
          <Text className="text-center text-body-sm">
            Mapa no disponible: falta EXPO_PUBLIC_MAPBOX_TOKEN.
          </Text>
          <Text className="text-center text-caption text-muted-foreground">
            Configure la variable en el archivo .env.
          </Text>
        </View>
      ) : (
        <View className="h-56 overflow-hidden rounded-lg border border-border bg-muted">
          {searching ? (
            <View className="flex-1 items-center justify-center gap-2.5">
              <ActivityIndicator size="large" className="text-asfalto" />
              <Text className="text-body-sm">Buscando su ubicación…</Text>
            </View>
          ) : (
            <>
              <MapView className="flex-1" onPress={pick}>
                <MapboxGL.Camera
                  zoomLevel={12}
                  centerCoordinate={[center.longitude, center.latitude]}
                />
                {point && (
                  <MapboxGL.PointAnnotation
                    id="picked-location"
                    coordinate={[point.longitude, point.latitude]}
                    anchor={PIN_TIP}
                    draggable
                    onDragEnd={pick}
                  >
                    <Pin />
                  </MapboxGL.PointAnnotation>
                )}
              </MapView>
              <View className="absolute bottom-2.5 left-2.5 right-16 items-start">
                <Text className="rounded-sm bg-card px-2.5 py-1.5 font-medium text-caption">
                  {point
                    ? `${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`
                    : 'Toque el mapa para elegir la ubicación'}
                </Text>
              </View>
              {useGps && (
                <Button
                  variant="outline"
                  size="icon"
                  accessibilityLabel="Usar mi ubicación"
                  className="absolute bottom-2.5 right-2.5"
                  onPress={() => {
                    setAsked(true);
                    void refresh();
                  }}
                >
                  <Icon as={LocateFixed} />
                </Button>
              )}
            </>
          )}
        </View>
      )}

      {noGps && hasToken && (
        <Alert variant="neutral">
          No tenemos la ubicación del teléfono. Toque el mapa para marcar dónde
          está.
        </Alert>
      )}
    </View>
  );
}
