import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useHeaderHeight } from '@react-navigation/elements';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Route, Wrench } from 'lucide-react-native';
import {
  COLOMBIA_LATITUDE_MAX,
  COLOMBIA_LATITUDE_MIN,
  COLOMBIA_LONGITUDE_MAX,
  COLOMBIA_LONGITUDE_MIN,
  MAX_SERVICE_PHOTOS,
  SERVICE_DESCRIPTION_MAX_LENGTH,
  VEHICLE_DESCRIPTION_MAX_LENGTH,
  SERVICE_REFERENCE_MAX_LENGTH,
  createServiceSchema,
  type VehicleType,
} from '@destrabe/shared';
import {
  PointBadge,
  PointSelector,
  RouteMapPicker,
  type MapPoint,
  type PointName,
} from '../../components/RouteMapPicker';
import { VehiclePicker } from '../../components/VehiclePicker';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  PhotoPicker,
  type LocalPhoto,
} from '../../components/photos/PhotoPicker';
import { Text } from '../../components/ui/text';
import { ToggleGroup } from '../../components/ui/toggle-group';
import { createService, type CreateServiceInput } from '../../lib/apiServices';
import { defaultCenter } from '../../lib/location';
import { useDeviceLocation } from '../../lib/useDeviceLocation';
import {
  descriptionError,
  keyboardAvoidingBehavior,
  referenceError,
} from '../../lib/keyboard';
import { usePhotoConfig } from '../../lib/usePhotoConfig';
import { pendingPhotosStore } from '../../stores/pendingPhotosStore';
import { apiErrorMessage, validationMessage } from '../../lib/inputErrors';
import { serviceTypeLabel } from '../../lib/status';
import { vehicleMissing } from '../../lib/vehicle';
import type { ClientStackParamList } from '../../navigation/ClientStack';

type Nav = NativeStackNavigationProp<ClientStackParamList, 'NewService'>;

type ServiceType = CreateServiceInput['type'];

const TYPES = [
  { value: 'BREAKDOWN', label: serviceTypeLabel('BREAKDOWN'), icon: Wrench },
  { value: 'TRANSFER', label: serviceTypeLabel('TRANSFER'), icon: Route },
] as const;

const OUTSIDE_COLOMBIA =
  'Destrabe solo funciona en Colombia. Elija un punto dentro del país.';

const inColombia = (lat: number, lng: number) =>
  lat >= COLOMBIA_LATITUDE_MIN &&
  lat <= COLOMBIA_LATITUDE_MAX &&
  lng >= COLOMBIA_LONGITUDE_MIN &&
  lng <= COLOMBIA_LONGITUDE_MAX;

const coords = (point: NonNullable<MapPoint>) =>
  `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`;

export default function NewServiceScreen() {
  const headerHeight = useHeaderHeight();
  const nav = useNavigation<Nav>();
  const { location, loading, refresh } = useDeviceLocation(true);
  const [type, setType] = useState<ServiceType>('BREAKDOWN');
  const [description, setDescription] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType | null>(null);
  const [vehicleDescription, setVehicleDescription] = useState('');
  const [showMissing, setShowMissing] = useState(false);
  const photoConfig = usePhotoConfig();
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [origin, setOrigin] = useState<MapPoint>(null);
  const [dest, setDest] = useState<MapPoint>(null);
  const [references, setReferences] = useState({ origin: '', dest: '' });
  const [selected, setSelected] = useState<PointName>('origin');
  const [done, setDone] = useState({ origin: false, dest: false });
  const [fromGps, setFromGps] = useState(false);
  const [asked, setAsked] = useState<PointName | null>(null);
  const [outside, setOutside] = useState(false);
  const [gpsFailed, setGpsFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reducing, setReducing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const sending = useRef(false);

  const isTransfer = type === 'TRANSFER';
  const descError = descriptionError(description);
  const ready = origin != null && dest != null && done.origin && done.dest;
  const vehicleGaps = vehicleMissing({
    type: vehicleType,
    description: vehicleDescription,
  });
  const refError = referenceError(references[selected]);
  const refsValid =
    referenceError(references.origin) == null &&
    referenceError(references.dest) == null;
  const canSubmit = ready && descError == null && refsValid && !reducing;
  const current = selected === 'origin' ? origin : dest;
  const searching = loading && !isTransfer && origin == null;
  const noGps =
    !loading &&
    location?.source === 'default' &&
    !isTransfer &&
    origin == null &&
    selected === 'origin';

  useEffect(() => {
    if (!location) return;
    if (location.source !== 'gps') {
      if (asked) {
        setAsked(null);
        setGpsFailed(true);
      }
      return;
    }
    const here = { lat: location.latitude, lng: location.longitude };
    if (!inColombia(here.lat, here.lng)) {
      setAsked(null);
      setOutside(true);
      return;
    }
    setGpsFailed(false);
    setOutside(false);
    if (asked) {
      if (asked === 'origin') {
        setOrigin(here);
        setFromGps(false);
      } else {
        setDest(here);
      }
      setAsked(null);
    } else if (!isTransfer && origin == null) {
      setOrigin(here);
      setFromGps(true);
    }
  }, [location, isTransfer]);

  const changeType = (next: ServiceType) => {
    setType(next);
    if (next === 'TRANSFER' && fromGps) {
      setOrigin(null);
      setFromGps(false);
      setDone((d) => ({ ...d, origin: false }));
    }
  };

  const select = (point: PointName) => {
    setSelected(point);
    setOutside(false);
    setGpsFailed(false);
  };

  const place = (point: PointName, lat: number, lng: number) => {
    setAsked(null);
    setGpsFailed(false);
    if (!inColombia(lat, lng)) {
      setOutside(true);
      return;
    }
    setOutside(false);
    if (point === 'origin') {
      setOrigin({ lat, lng });
      setFromGps(false);
    } else {
      setDest({ lat, lng });
    }
  };

  const confirm = () => {
    const other: PointName = selected === 'origin' ? 'dest' : 'origin';
    setDone({ ...done, [selected]: true });
    if (!done[other]) select(other);
  };

  const locate = () => {
    setGpsFailed(false);
    setAsked(selected);
    void refresh();
  };

  const handleSubmit = async () => {
    if (!canSubmit || !origin || !dest || sending.current) return;
    if (vehicleGaps.summary || !vehicleType) {
      setShowMissing(true);
      setFailure(null);
      return;
    }
    const input = {
      type,
      originLat: origin.lat,
      originLng: origin.lng,
      destLat: dest.lat,
      destLng: dest.lng,
      originReference: references.origin.trim() || undefined,
      destReference: references.dest.trim() || undefined,
      description: description.trim() || undefined,
      vehicleType,
      vehicleDescription: vehicleDescription.trim(),
    };
    const invalid = validationMessage(createServiceSchema, input);
    setFailure(invalid);
    if (invalid) return;
    sending.current = true;
    setSubmitting(true);
    try {
      const created = await createService(input);
      if (photos.length > 0) {
        pendingPhotosStore.getState().enqueue(
          created.id,
          photos.map((photo) => photo.uri),
        );
        nav.replace('ServiceDetail', { serviceId: created.id });
      } else {
        nav.goBack();
      }
    } catch (err: unknown) {
      setFailure(apiErrorMessage(err, 'No pudimos enviar su solicitud.'));
      sending.current = false;
      setSubmitting(false);
    }
  };

  const fallback = defaultCenter();
  const focus = current ?? (selected === 'origin' ? dest : origin);
  const center = focus
    ? { latitude: focus.lat, longitude: focus.lng }
    : location
      ? { latitude: location.latitude, longitude: location.longitude }
      : fallback;

  const hint =
    current != null
      ? null
      : selected === 'dest'
        ? 'Toque el mapa donde llevamos el vehículo.'
        : isTransfer
          ? 'Toque el mapa donde está el vehículo. Puede ser lejos de usted.'
          : 'Toque el mapa donde está el vehículo.';

  const guidance = (() => {
    if (outside) return null;
    if (selected === 'dest') {
      return current
        ? 'Toque el mapa o arrastre el pin para corregirlo.'
        : 'Si aún no sabe a qué taller va, marque un punto aproximado.';
    }
    if (current) {
      return 'Toque el mapa o arrastre el pin si el vehículo está en otro punto.';
    }
    if (searching) return 'Mientras tanto, puede tocar el mapa para marcarla.';
    if (noGps) return null;
    return 'Todavía no la marca. El botón de ubicación la pone donde está usted.';
  })();

  const title =
    selected === 'origin'
      ? fromGps
        ? 'Recogida en su ubicación'
        : 'Recogida'
      : 'Destino';
  const missing = [
    origin == null ? 'Falta la recogida: tóquela en el mapa.' : null,
    dest == null && selected === 'dest'
      ? 'Falta el destino: tóquelo en el mapa.'
      : null,
  ].filter((line) => line != null);

  return (
    <SafeAreaView
      edges={['bottom', 'left', 'right']}
      className="flex-1 bg-background"
    >
      <KeyboardAvoidingView
        className="flex-1"
        behavior={keyboardAvoidingBehavior()}
        keyboardVerticalOffset={headerHeight}
      >
        <ScrollView
          contentContainerClassName="gap-4 p-4"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-1.5">
            <Text className="font-semibold text-body-sm">Tipo de servicio</Text>
            <ToggleGroup
              accessibilityLabel="Tipo de servicio"
              options={TYPES}
              value={type}
              onValueChange={changeType}
            />
          </View>

          <PointSelector selected={selected} done={done} onSelect={select} />

          <RouteMapPicker
            origin={origin}
            dest={dest}
            center={center}
            searching={searching}
            hint={hint}
            onPick={(lat, lng) => place(selected, lat, lng)}
            onDrag={place}
            onLocate={locate}
          />

          {ready ? (
            <View className="gap-3">
              {(['origin', 'dest'] as const).map((name) => {
                const point = name === 'origin' ? origin : dest;
                return (
                  <View key={name} className="flex-row items-center gap-3">
                    <PointBadge point={name} size={32} />
                    <View className="flex-1">
                      <Text className="font-semibold text-body">
                        {name === 'origin' ? 'Recogida' : 'Destino'}
                      </Text>
                      <Text className="text-body-sm text-muted-foreground">
                        {coords(point!)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <View className="gap-1.5">
              <View className="flex-row items-center gap-3">
                <PointBadge point={selected} size={32} />
                <View className="flex-1">
                  <Text className="font-semibold text-body">{title}</Text>
                  {current && (
                    <Text className="text-body-sm text-muted-foreground">
                      {coords(current)}
                    </Text>
                  )}
                </View>
              </View>
              {guidance && (
                <Text className="text-body-sm text-muted-foreground">
                  {guidance}
                </Text>
              )}
            </View>
          )}

          {outside && <Alert variant="danger">{OUTSIDE_COLOMBIA}</Alert>}
          {(noGps || gpsFailed) && !outside && (
            <Alert variant="neutral">
              {noGps
                ? 'No tenemos la ubicación del teléfono. Marque la recogida en el mapa o active la ubicación en Ajustes.'
                : 'No tenemos la ubicación del teléfono. Marque el punto en el mapa o active la ubicación en Ajustes.'}
            </Alert>
          )}

          <VehiclePicker
            value={vehicleType}
            onValueChange={setVehicleType}
            error={showMissing ? vehicleGaps.type : null}
            disabled={submitting}
          />

          <Input
            label="Marca y línea *"
            accessibilityLabel="Marca y línea"
            placeholder="Ej.: Chevrolet Spark"
            help="Sin año ni placa."
            value={vehicleDescription}
            onChangeText={setVehicleDescription}
            maxLength={VEHICLE_DESCRIPTION_MAX_LENGTH}
            error={showMissing ? vehicleGaps.description : null}
            disabled={submitting}
          />

          <Input
            label={`Punto de referencia de la ${selected === 'origin' ? 'recogida' : 'destino'} (opcional)`}
            placeholder="Ej.: frente a la bomba Terpel"
            value={references[selected]}
            onChangeText={(text) =>
              setReferences({ ...references, [selected]: text })
            }
            counter={SERVICE_REFERENCE_MAX_LENGTH}
            error={refError}
            disabled={submitting}
          />

          <Input
            label="Descripción"
            placeholder="Cuéntele al operador qué pasó"
            value={description}
            onChangeText={setDescription}
            counter={SERVICE_DESCRIPTION_MAX_LENGTH}
            error={descError}
            disabled={submitting}
            multiline
            inputClassName="max-h-40"
          />

          {photoConfig && (
            <PhotoPicker
              photos={photos}
              disabled={submitting}
              onBusyChange={setReducing}
              onAdd={(uris) =>
                setPhotos((current) =>
                  [
                    ...current,
                    ...uris.map((uri, index) => ({
                      id: `${Date.now()}-${current.length + index}`,
                      uri,
                    })),
                  ].slice(0, MAX_SERVICE_PHOTOS),
                )
              }
              onRemove={(id) =>
                setPhotos((current) => current.filter((p) => p.id !== id))
              }
            />
          )}
        </ScrollView>

        <View className="gap-2 border-t border-border bg-card p-4">
          {showMissing && vehicleGaps.summary && (
            <Alert variant="danger">{vehicleGaps.summary}</Alert>
          )}
          {failure && <Alert variant="danger">{failure}</Alert>}
          {ready ? (
            <Button
              size="lg"
              loading={submitting}
              disabled={!canSubmit}
              onPress={() => void handleSubmit()}
            >
              <Text>{submitting ? 'Solicitando…' : 'Solicitar'}</Text>
            </Button>
          ) : (
            <Button
              size="lg"
              disabled={current == null || refError != null}
              onPress={confirm}
            >
              <Text>
                {selected === 'origin'
                  ? 'Confirmar recogida'
                  : 'Confirmar destino'}
              </Text>
            </Button>
          )}
          {!submitting && ready && (
            <>
              <Text className="text-center text-caption text-muted-foreground">
                Toque «Recogida» o «Destino» para corregir un punto.
              </Text>
              {canSubmit && (
                <Text className="text-center text-caption text-muted-foreground">
                  Si no acepta una cotización en 15 minutos, la solicitud se
                  cancela.
                </Text>
              )}
            </>
          )}
          {!ready &&
            missing.map((line) => (
              <Text
                key={line}
                className="text-center text-caption text-muted-foreground"
              >
                {line}
              </Text>
            ))}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
