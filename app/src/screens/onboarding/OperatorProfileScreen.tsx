import React, { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  createOperatorProfileSchema,
  type VehicleType,
} from '@destrabe/shared';
import { VehicleTypesPicker } from '../../components/VehicleTypesPicker';
import { PhotoAdder } from '../../components/photos/PhotoAdder';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import {
  OPERATOR_PHOTO_DENIED,
  OPERATOR_PHOTO_INTRO,
} from '../operator/OperatorPhotoScreen';
import { Switch } from '../../components/ui/switch';
import { Text } from '../../components/ui/text';
import { createOperatorProfile } from '../../lib/apiOnboarding';
import { uploadOperatorPhoto } from '../../lib/apiPhotos';
import { usePhotoConfig } from '../../lib/usePhotoConfig';
import { keyboardAvoidingBehavior } from '../../lib/keyboard';
import { NO_VEHICLE_TYPES } from '../../lib/vehicle';
import { errorCode, nextStep } from '../../lib/userMessage';
import { authStore } from '../../stores/authStore';

const FIELD_ERRORS: Record<string, string> = {
  truckType: 'El tipo de grúa admite máximo 60 caracteres.',
  vehicleTypes: NO_VEHICLE_TYPES,
  licensePlate: 'Revise la placa: formato AAA123 o AAA12B, sin guiones.',
};

export default function OperatorProfileScreen() {
  const headerHeight = useHeaderHeight();
  const [truckType, setTruckType] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [vehicleTypes, setVehicleTypes] = useState<VehicleType[]>([]);
  const photos = usePhotoConfig();
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [changingPhoto, setChangingPhoto] = useState(false);
  const [photoLost, setPhotoLost] = useState(false);
  const [available, setAvailable] = useState(false);
  const [invalid, setInvalid] = useState<string[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const sending = useRef(false);

  const canSubmit =
    truckType.trim().length > 0 && licensePlate.trim().length > 0;
  const fieldError = (field: string) =>
    invalid.includes(field) ? FIELD_ERRORS[field] : null;
  const edit =
    <T,>(field: string, set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setInvalid((fields) => fields.filter((f) => f !== field));
    };

  const handleSubmit = async () => {
    if (!canSubmit || sending.current) return;
    const input = {
      truckType: truckType.trim(),
      licensePlate: licensePlate.trim(),
      vehicleTypes,
      available,
    };
    const result = createOperatorProfileSchema.safeParse(input);
    setFailure(null);
    setInvalid(
      result.success
        ? []
        : result.error.issues.map((issue) => String(issue.path[0])),
    );
    if (!result.success) return;
    sending.current = true;
    setSubmitting(true);
    try {
      await createOperatorProfile(input);
    } catch (err: unknown) {
      if (errorCode(err) !== 'PROFILE_ALREADY_EXISTS') {
        setFailure(nextStep(err));
        sending.current = false;
        setSubmitting(false);
        return;
      }
    }
    if (photoUri) {
      try {
        await uploadOperatorPhoto(photoUri);
      } catch {
        setPhotoLost(true);
        return;
      }
    }
    authStore.setState({ profileReady: true });
  };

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
          contentContainerClassName="gap-5 p-4"
          keyboardShouldPersistTaps="handled"
        >
          <Text className="text-body-sm text-muted-foreground">
            Estos datos los ven los clientes cuando reciben su cotización.
          </Text>

          <Input
            label="Tipo de grúa *"
            placeholder="Ej.: grúa de plataforma, grúa de gancho"
            value={truckType}
            onChangeText={edit('truckType', setTruckType)}
            error={fieldError('truckType')}
            disabled={submitting}
          />

          <Input
            label="Placa *"
            placeholder="Ej.: ABC123"
            help="Formato AAA123 o AAA12B."
            value={licensePlate}
            onChangeText={edit('licensePlate', setLicensePlate)}
            error={fieldError('licensePlate')}
            disabled={submitting}
            autoCapitalize="characters"
          />

          <View className="gap-2">
            <View className="gap-1">
              <Text className="font-semibold text-body-sm">
                Vehículos que carga *
              </Text>
              <Text className="text-body-sm text-muted-foreground">
                Solo recibirá solicitudes de los tipos que marque. Puede
                cambiarlos en Cuenta.
              </Text>
            </View>
            <VehicleTypesPicker
              value={vehicleTypes}
              onValueChange={edit('vehicleTypes', setVehicleTypes)}
              error={fieldError('vehicleTypes')}
              disabled={submitting}
            />
          </View>

          {photos && (
            <View className="gap-2">
              <Text className="font-semibold text-body-sm">
                Foto de la grúa{' '}
                <Text className="text-body-sm font-normal text-muted-foreground">
                  (opcional)
                </Text>
              </Text>
              <Text className="text-body-sm text-muted-foreground">
                {OPERATOR_PHOTO_INTRO}
              </Text>
              {photoUri && (
                <View className="flex-row items-center gap-3">
                  <Image
                    testID="operator-photo-local"
                    source={{ uri: photoUri }}
                    className="size-[88px] rounded-lg border border-border bg-muted"
                    resizeMode="cover"
                  />
                  <View className="flex-1 gap-2">
                    <Button
                      variant="outline"
                      disabled={submitting}
                      onPress={() => setChangingPhoto((open) => !open)}
                    >
                      <Text>Cambiar</Text>
                    </Button>
                    <Button
                      variant="destructive-outline"
                      disabled={submitting}
                      onPress={() => {
                        setPhotoUri(null);
                        setChangingPhoto(false);
                      }}
                    >
                      <Text>Quitar</Text>
                    </Button>
                  </View>
                </View>
              )}
              {(!photoUri || changingPhoto) && (
                <PhotoAdder
                  remaining={1}
                  disabled={submitting}
                  deniedMessage={OPERATOR_PHOTO_DENIED}
                  onAdd={(uris) => {
                    setPhotoUri(uris[0] ?? null);
                    setChangingPhoto(false);
                  }}
                />
              )}
            </View>
          )}

          <Card className="flex-row items-center gap-3">
            <View className="flex-1">
              <Text className="font-semibold text-body-sm">
                Quedar disponible al terminar
              </Text>
              <Text className="text-caption text-muted-foreground">
                Puede cambiarlo después.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Quedar disponible al terminar"
              checked={available}
              onCheckedChange={setAvailable}
              disabled={submitting}
            />
          </Card>
        </ScrollView>

        <View className="gap-2 border-t border-border bg-card p-4">
          {failure && (
            <Alert variant="danger" title="No se creó su perfil.">
              {failure}
            </Alert>
          )}
          {photoLost ? (
            <>
              <Alert variant="warning">
                Su perfil quedó creado, pero la foto no se subió. Puede subirla
                desde Cuenta › Foto de la grúa.
              </Alert>
              <Button
                size="lg"
                onPress={() => authStore.setState({ profileReady: true })}
              >
                <Text>Continuar</Text>
              </Button>
            </>
          ) : (
            <>
              <Button
                size="lg"
                loading={submitting}
                disabled={!canSubmit}
                onPress={() => void handleSubmit()}
              >
                <Text>{submitting ? 'Creando perfil…' : 'Crear perfil'}</Text>
              </Button>
              {!canSubmit && (
                <Text className="text-center text-caption text-muted-foreground">
                  Complete el tipo de grúa y la placa.
                </Text>
              )}
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
