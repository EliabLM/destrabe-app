import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useHeaderHeight } from '@react-navigation/elements';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Route, Wrench } from 'lucide-react-native';
import {
  SERVICE_DESCRIPTION_MAX_LENGTH,
  createServiceSchema,
} from '@destrabe/shared';
import { MapPicker } from '../../components/MapPicker';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Text } from '../../components/ui/text';
import { ToggleGroup } from '../../components/ui/toggle-group';
import { createService, type CreateServiceInput } from '../../lib/apiServices';
import { descriptionError, keyboardAvoidingBehavior } from '../../lib/keyboard';
import { apiErrorMessage, validationMessage } from '../../lib/inputErrors';
import { serviceTypeLabel } from '../../lib/status';
import type { ClientStackParamList } from '../../navigation/ClientStack';

type Nav = NativeStackNavigationProp<ClientStackParamList, 'NewService'>;

type ServiceType = CreateServiceInput['type'];
type Point = { lat: number; lng: number } | null;

const TYPES = [
  { value: 'BREAKDOWN', label: serviceTypeLabel('BREAKDOWN'), icon: Wrench },
  { value: 'TRANSFER', label: serviceTypeLabel('TRANSFER'), icon: Route },
] as const;

export default function NewServiceScreen() {
  const headerHeight = useHeaderHeight();
  const nav = useNavigation<Nav>();
  const [type, setType] = useState<ServiceType>('BREAKDOWN');
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [origin, setOrigin] = useState<Point>(null);
  const [dest, setDest] = useState<Point>(null);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Corta un segundo toque que llegue antes de redibujar el botón.
  const sending = useRef(false);

  const isTransfer = type === 'TRANSFER';
  const missingDest = isTransfer && dest == null;
  const descError = descriptionError(description);
  const canSubmit = origin != null && !missingDest && descError == null;

  const handleSubmit = async () => {
    if (!canSubmit || !origin || sending.current) return;
    const input = {
      type,
      originLat: origin.lat,
      originLng: origin.lng,
      destLat: isTransfer ? dest?.lat : undefined,
      destLng: isTransfer ? dest?.lng : undefined,
      description: description.trim() || undefined,
      photoUrl: photoUrl.trim() || undefined,
    };
    const invalid = validationMessage(createServiceSchema, input);
    setFailure(invalid);
    if (invalid) return;
    sending.current = true;
    setSubmitting(true);
    try {
      await createService(input);
      nav.goBack();
    } catch (err: unknown) {
      setFailure(apiErrorMessage(err, 'No pudimos enviar su solicitud.'));
      sending.current = false;
      setSubmitting(false);
    }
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
          <View className="gap-1.5">
            <Text className="font-semibold text-body-sm">Tipo de servicio</Text>
            <ToggleGroup
              accessibilityLabel="Tipo de servicio"
              options={TYPES}
              value={type}
              onValueChange={setType}
            />
          </View>

          <MapPicker
            label="Origen *"
            hint={
              isTransfer
                ? 'Dónde está el vehículo.'
                : 'Mueva el pin al lugar donde necesita la grúa.'
            }
            latitude={origin?.lat ?? null}
            longitude={origin?.lng ?? null}
            onPick={(lat, lng) => setOrigin({ lat, lng })}
          />

          {isTransfer && (
            <MapPicker
              label="Destino *"
              hint="A dónde lo llevamos."
              latitude={dest?.lat ?? null}
              longitude={dest?.lng ?? null}
              onPick={(lat, lng) => setDest({ lat, lng })}
              useGps={false}
              fallbackCenter={
                origin
                  ? { latitude: origin.lat, longitude: origin.lng }
                  : undefined
              }
            />
          )}

          <Input
            label="Descripción"
            placeholder="Cuéntele al operador qué pasó"
            value={description}
            onChangeText={setDescription}
            counter={SERVICE_DESCRIPTION_MAX_LENGTH}
            error={descError}
            disabled={submitting}
            multiline
            // Con tope, un texto largo se desplaza dentro del campo.
            inputClassName="max-h-40"
          />

          <Input
            label="Foto (enlace, opcional)"
            placeholder="https://…"
            value={photoUrl}
            onChangeText={setPhotoUrl}
            disabled={submitting}
            keyboardType="url"
            autoCapitalize="none"
          />
        </ScrollView>

        <View className="gap-2 border-t border-border bg-card p-4">
          {failure && <Alert variant="danger">{failure}</Alert>}
          <Button
            size="lg"
            loading={submitting}
            disabled={!canSubmit}
            onPress={() => void handleSubmit()}
          >
            <Text>{submitting ? 'Solicitando…' : 'Solicitar'}</Text>
          </Button>
          {!submitting && (missingDest || canSubmit) && (
            <Text className="text-center text-caption text-muted-foreground">
              {missingDest
                ? 'Marque el destino en el mapa para continuar.'
                : 'Si no acepta una cotización en 15 minutos, la solicitud se cancela.'}
            </Text>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
