import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useHeaderHeight } from '@react-navigation/elements';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { createServiceSchema } from '@destrabe/shared';
import LocationPicker from '../../components/LocationPicker';
import { createService } from '../../lib/apiServices';
import { descriptionError, keyboardAvoidingBehavior } from '../../lib/keyboard';
import { apiErrorMessage, validationMessage } from '../../lib/inputErrors';
import type { ClientStackParamList } from '../../navigation/ClientStack';

type Nav = NativeStackNavigationProp<ClientStackParamList, 'NewService'>;

type ServiceType = 'BREAKDOWN' | 'TRANSFER';

export default function NewServiceScreen() {
  const headerHeight = useHeaderHeight();
  const nav = useNavigation<Nav>();
  const [type, setType] = useState<ServiceType>('BREAKDOWN');
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [dest, setDest] = useState<{ lat: number; lng: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const descError = descriptionError(description);
  const canSubmit =
    origin != null &&
    (type !== 'TRANSFER' || dest != null) &&
    descError == null;

  const handleSubmit = async () => {
    if (!canSubmit || !origin) return;
    const input = {
      type,
      originLat: origin.lat,
      originLng: origin.lng,
      destLat: type === 'TRANSFER' ? dest?.lat : undefined,
      destLng: type === 'TRANSFER' ? dest?.lng : undefined,
      description: description.trim() || undefined,
      photoUrl: photoUrl.trim() || undefined,
    };
    const invalid = validationMessage(createServiceSchema, input);
    if (invalid) {
      Alert.alert('Datos inválidos', invalid);
      return;
    }
    setSubmitting(true);
    try {
      await createService(input);
      nav.goBack();
    } catch (err: unknown) {
      Alert.alert('Error', apiErrorMessage(err, 'Error al crear servicio'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={keyboardAvoidingBehavior()}
        keyboardVerticalOffset={headerHeight}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>Nuevo Servicio</Text>

          {/* Type picker */}
          <Text style={styles.label}>Tipo de servicio</Text>
          <View style={styles.typeRow}>
            <TouchableOpacity
              style={[
                styles.typeBtn,
                type === 'BREAKDOWN' && styles.typeBtnActive,
              ]}
              onPress={() => setType('BREAKDOWN')}
            >
              <Text
                style={[
                  styles.typeBtnText,
                  type === 'BREAKDOWN' && styles.typeBtnTextActive,
                ]}
              >
                Avería
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.typeBtn,
                type === 'TRANSFER' && styles.typeBtnActive,
              ]}
              onPress={() => setType('TRANSFER')}
            >
              <Text
                style={[
                  styles.typeBtnText,
                  type === 'TRANSFER' && styles.typeBtnTextActive,
                ]}
              >
                Transfer
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Origen *</Text>
          <Text style={styles.hint}>
            Mueve el pin al lugar donde necesitas asistencia.
          </Text>
          <LocationPicker
            latitude={origin?.lat ?? null}
            longitude={origin?.lng ?? null}
            onPick={(lat, lng) => setOrigin({ lat, lng })}
          />

          {type === 'TRANSFER' && (
            <>
              <Text style={styles.label}>Destino *</Text>
              <LocationPicker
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
            </>
          )}

          <Text style={styles.label}>Descripción</Text>
          <TextInput
            style={[
              styles.input,
              styles.textArea,
              descError != null && styles.inputError,
            ]}
            placeholder="Describe el problema..."
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={3}
            scrollEnabled
          />
          {descError != null && <Text style={styles.error}>{descError}</Text>}

          <Text style={styles.label}>Foto (URL)</Text>
          <TextInput
            style={styles.input}
            placeholder="https://..."
            value={photoUrl}
            onChangeText={setPhotoUrl}
            keyboardType="url"
            autoCapitalize="none"
          />
          <Text style={styles.hint}>Opcional. Debe empezar por https://</Text>

          <TouchableOpacity
            style={[styles.button, !canSubmit && styles.buttonDisabled]}
            onPress={handleSubmit}
            disabled={!canSubmit || submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Solicitar</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  scroll: { padding: 24, paddingBottom: 48 },
  title: { fontSize: 28, fontWeight: 'bold', marginBottom: 20 },
  label: { fontSize: 14, fontWeight: '600', marginBottom: 4, color: '#333' },
  hint: { fontSize: 13, color: '#999', marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 16,
    backgroundColor: '#fafafa',
  },
  textArea: { height: 96, textAlignVertical: 'top' },
  inputError: { borderColor: '#d93025', marginBottom: 4 },
  error: { fontSize: 13, color: '#d93025', marginBottom: 16 },
  typeRow: { flexDirection: 'row', marginBottom: 20, gap: 12 },
  typeBtn: {
    flex: 1,
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    alignItems: 'center',
  },
  typeBtnActive: {
    backgroundColor: '#1a73e8',
    borderColor: '#1a73e8',
  },
  typeBtnText: { fontSize: 16, color: '#333', fontWeight: '500' },
  typeBtnTextActive: { color: '#fff' },
  button: {
    backgroundColor: '#1a73e8',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
