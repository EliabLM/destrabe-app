import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import MapboxPicker from './MapboxPicker';
import { useDeviceLocation } from '../lib/useDeviceLocation';

export interface LocationPickerProps {
  latitude: number | null;
  longitude: number | null;
  onPick: (lat: number, lng: number) => void;
  label?: string;
  /** Si es false, no propone la posición GPS al abrir. */
  useGps?: boolean;
  /** Dónde abre el mapa si aún no hay punto (por defecto, Cartagena). */
  fallbackCenter?: { latitude: number; longitude: number };
}

/**
 * Selector de ubicación: propone la posición GPS (si hay permiso) y deja
 * mover el pin; sin permiso o sin señal abre en Cartagena y se elige en el mapa.
 */
export default function LocationPicker({
  latitude,
  longitude,
  onPick,
  label,
  useGps = true,
  fallbackCenter,
}: LocationPickerProps) {
  const { location, loading } = useDeviceLocation(useGps);
  const empty = latitude == null || longitude == null;

  useEffect(() => {
    if (useGps && empty && location?.source === 'gps') {
      onPick(location.latitude, location.longitude);
    }
    // Solo propone el GPS una vez, cuando llega.
  }, [location]);

  if (loading && empty) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator />
        <Text style={styles.text}>Buscando tu ubicación…</Text>
      </View>
    );
  }

  return (
    <View>
      <MapboxPicker
        latitude={latitude}
        longitude={longitude}
        onPick={onPick}
        label={label}
        fallbackCenter={fallbackCenter}
      />
      {useGps && location?.source === 'default' && empty && (
        <Text style={styles.text}>
          Sin ubicación del teléfono: elige el punto en el mapa.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { height: 200, justifyContent: 'center', alignItems: 'center' },
  text: { fontSize: 13, color: '#888', marginBottom: 8 },
});
