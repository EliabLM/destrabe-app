import * as React from 'react';
import { View } from 'react-native';
import { ImageOff } from 'lucide-react-native';
import { cssInterop } from 'nativewind';
import MapboxGL from '../lib/useMapbox';
import { PointBadge, type MapPoint, type PointName } from './RouteMapPicker';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

const MapView = cssInterop(MapboxGL.MapView, { className: 'style' });

const APPROX_RADIUS_METERS = 110;
const METERS_PER_DEGREE = 111_320;
const CIRCLE_STEPS = 32;
const COLORS: Record<PointName, string> = {
  origin: '#111827',
  dest: '#FFB000',
};

type Point = NonNullable<MapPoint>;

function circle(center: Point): GeoJSON.Position[] {
  const lngScale = Math.cos((center.lat * Math.PI) / 180);
  return Array.from({ length: CIRCLE_STEPS + 1 }, (_, i) => {
    const angle = (2 * Math.PI * i) / CIRCLE_STEPS;
    return [
      center.lng +
        (APPROX_RADIUS_METERS * Math.cos(angle)) /
          (METERS_PER_DEGREE * lngScale),
      center.lat + (APPROX_RADIUS_METERS * Math.sin(angle)) / METERS_PER_DEGREE,
    ];
  });
}

function shapes(points: [PointName, Point][]): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = points.map(([name, point]) => ({
    type: 'Feature',
    properties: { color: COLORS[name] },
    geometry: { type: 'Polygon', coordinates: [circle(point)] },
  }));
  if (points.length === 2) {
    features.push({
      type: 'Feature',
      properties: { color: COLORS.origin },
      geometry: {
        type: 'LineString',
        coordinates: points.map(([, p]) => [p.lng, p.lat]),
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

function camera(points: Point[]) {
  const latPad = APPROX_RADIUS_METERS / METERS_PER_DEGREE;
  const lngPad = Math.max(
    ...points.map((p) => latPad / Math.cos((p.lat * Math.PI) / 180)),
  );
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return {
    bounds: {
      ne: [Math.max(...lngs) + lngPad, Math.max(...lats) + latPad],
      sw: [Math.min(...lngs) - lngPad, Math.min(...lats) - latPad],
      paddingTop: 60,
      paddingBottom: 40,
      paddingLeft: 40,
      paddingRight: 40,
    },
  };
}

export function ApproxRouteMap({
  origin,
  dest,
}: {
  origin: Point;
  dest: MapPoint;
}) {
  if (!process.env.EXPO_PUBLIC_MAPBOX_TOKEN) {
    return (
      <View className="h-48 items-center justify-center gap-2 rounded-lg border border-border bg-muted p-6">
        <Icon as={ImageOff} size={24} className="text-muted-foreground" />
        <Text className="text-center text-body-sm">
          Mapa no disponible: falta EXPO_PUBLIC_MAPBOX_TOKEN.
        </Text>
      </View>
    );
  }

  const points: [PointName, Point][] = dest
    ? [
        ['origin', origin],
        ['dest', dest],
      ]
    : [['origin', origin]];

  return (
    <View className="h-48 overflow-hidden rounded-lg border border-border bg-muted">
      <MapView
        className="flex-1"
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
      >
        <MapboxGL.Camera
          {...camera(points.map(([, p]) => p))}
          animationDuration={0}
        />
        <MapboxGL.ShapeSource id="approx-route" shape={shapes(points)}>
          <MapboxGL.FillLayer
            id="approx-area"
            filter={['==', ['geometry-type'], 'Polygon']}
            style={{ fillColor: ['get', 'color'], fillOpacity: 0.15 }}
          />
          <MapboxGL.LineLayer
            id="approx-edge"
            style={{
              lineColor: ['get', 'color'],
              lineWidth: 2,
              lineDasharray: [2, 2],
            }}
          />
        </MapboxGL.ShapeSource>
        {points.map(([name, point]) => (
          <MapboxGL.PointAnnotation
            key={name}
            id={`preview-${name}`}
            coordinate={[point.lng, point.lat]}
          >
            <View collapsable={false}>
              <PointBadge point={name} size={28} />
            </View>
          </MapboxGL.PointAnnotation>
        ))}
      </MapView>
      <View
        pointerEvents="none"
        className="absolute left-2.5 top-2.5 rounded-md bg-card px-3 py-1.5"
      >
        <Text className="font-medium text-body-sm">Puntos aproximados</Text>
      </View>
    </View>
  );
}
