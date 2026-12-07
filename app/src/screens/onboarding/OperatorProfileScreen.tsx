import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createOperatorProfileSchema } from '@destrabe/shared';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Switch } from '../../components/ui/switch';
import { Text } from '../../components/ui/text';
import { createOperatorProfile } from '../../lib/apiOnboarding';
import { keyboardAvoidingBehavior } from '../../lib/keyboard';
import { nextStep } from '../../lib/userMessage';
import { authStore } from '../../stores/authStore';

/** Texto junto a cada campo que no pasa la validación del backend. */
const FIELD_ERRORS: Record<string, string> = {
  truckType: 'El tipo de vehículo admite máximo 60 caracteres.',
  licensePlate: 'Revise la placa: formato AAA123 o AAA12B, sin guiones.',
  photoUrl: 'Debe empezar por https://',
};

export default function OperatorProfileScreen() {
  const headerHeight = useHeaderHeight();
  const [truckType, setTruckType] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [available, setAvailable] = useState(false);
  const [invalid, setInvalid] = useState<string[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Corta un segundo toque que llegue antes de redibujar el botón.
  const sending = useRef(false);

  const canSubmit =
    truckType.trim().length > 0 && licensePlate.trim().length > 0;
  const fieldError = (field: string) =>
    invalid.includes(field) ? FIELD_ERRORS[field] : null;
  /** Al corregir un campo se quita su aviso. */
  const edit =
    (field: string, set: (text: string) => void) => (text: string) => {
      set(text);
      setInvalid((fields) => fields.filter((f) => f !== field));
    };

  const handleSubmit = async () => {
    if (!canSubmit || sending.current) return;
    const input = {
      truckType: truckType.trim(),
      licensePlate: licensePlate.trim(),
      photoUrl: photoUrl.trim() || undefined,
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
      // Perfil creado → RootStack pasa a las pestañas del operador.
      authStore.setState({ profileReady: true });
    } catch (err: unknown) {
      setFailure(nextStep(err));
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
          <Text className="text-body-sm text-muted-foreground">
            Estos datos los ven los clientes cuando reciben su cotización.
          </Text>

          <Input
            label="Tipo de vehículo *"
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

          <Input
            label="Foto del vehículo (enlace, opcional)"
            placeholder="https://…"
            value={photoUrl}
            onChangeText={edit('photoUrl', setPhotoUrl)}
            error={fieldError('photoUrl')}
            disabled={submitting}
            keyboardType="url"
            autoCapitalize="none"
          />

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
              Complete el tipo de vehículo y la placa.
            </Text>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
