import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { OperatorServiceItem } from '@destrabe/shared';
import { updateServiceStatus } from '../../lib/apiServices';
import { listActiveOperatorServices } from '../../lib/apiOperatorServices';
import { canCompleteService, formatCop } from '../../lib/paymentFlow';
import { useFeature } from '../../stores/featuresStore';

const PAYMENT_LABEL: Record<string, string> = {
  PENDING: 'Pago pendiente',
  CONFIRMED: 'Pago confirmado',
  FAILED: 'Pago rechazado',
  CANCELLED: 'Pago cancelado',
};

export default function ActiveServiceScreen() {
  const enabled = useFeature('serviciosOperador');
  const [service, setService] = useState<OperatorServiceItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState(false);

  const fetchActive = useCallback(async () => {
    if (!enabled) {
      setService(null);
      setLoading(false);
      return;
    }
    try {
      const active = (await listActiveOperatorServices())[0] ?? null;
      setService(active);
    } catch {
      setService(null);
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchActive();
    }, [fetchActive]),
  );

  const handleComplete = async () => {
    if (!service) return;
    setCompleting(true);
    try {
      await updateServiceStatus(service.id, 'COMPLETED');
      Alert.alert('Servicio completado', 'Gracias por tu trabajo.', [
        { text: 'OK', onPress: () => fetchActive() },
      ]);
    } catch (err: unknown) {
      const error = err as {
        response?: { status?: number; data?: { message?: string } };
        message?: string;
      };
      if (error?.response?.status === 409) {
        Alert.alert(
          'Pago pendiente',
          'El pago debe confirmarse antes de completar el servicio.',
        );
      } else {
        const msg =
          error?.response?.data?.message ??
          error?.message ??
          'Error al completar servicio';
        Alert.alert('Error', msg);
      }
    } finally {
      setCompleting(false);
    }
  };

  const canComplete = canCompleteService(service?.payment);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" />
        </View>
      </SafeAreaView>
    );
  }

  if (!service) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.emptyText}>
            {enabled
              ? 'No tienes un servicio activo en este momento.'
              : 'La lista de servicios no está disponible todavía.'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.inner}>
        <Text style={styles.title}>Servicio Activo</Text>

        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Tipo</Text>
            <Text style={styles.value}>
              {service.type === 'BREAKDOWN' ? 'Avería' : 'Transfer'}
            </Text>
          </View>

          {service.description && (
            <View style={styles.row}>
              <Text style={styles.label}>Descripción</Text>
              <Text style={styles.value}>{service.description}</Text>
            </View>
          )}

          <View style={styles.row}>
            <Text style={styles.label}>Origen</Text>
            <Text style={styles.value}>
              {service.originAddress ??
                `${service.originLat.toFixed(4)}, ${service.originLng.toFixed(4)}`}
            </Text>
          </View>

          {(service.destAddress || service.destLat != null) && (
            <View style={styles.row}>
              <Text style={styles.label}>Destino</Text>
              <Text style={styles.value}>
                {service.destAddress ??
                  `${service.destLat?.toFixed(4)}, ${service.destLng?.toFixed(4)}`}
              </Text>
            </View>
          )}

          <View style={styles.row}>
            <Text style={styles.label}>Pago</Text>
            <Text style={styles.value}>
              {service.payment
                ? `${PAYMENT_LABEL[service.payment.status] ?? service.payment.status} · ${formatCop(service.payment.amount)}`
                : 'Sin pago'}
            </Text>
          </View>

          <View style={styles.statusBadge}>
            <Text style={styles.statusText}>{service.status}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.completeBtn, !canComplete && styles.completeBtnOff]}
          onPress={handleComplete}
          disabled={completing || !canComplete}
        >
          {completing ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.completeBtnText}>Marcar completado</Text>
          )}
        </TouchableOpacity>
        {!canComplete && (
          <Text style={styles.hint}>
            Podrás completarlo cuando el pago esté confirmado.
          </Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  inner: { flex: 1, padding: 24 },
  title: { fontSize: 28, fontWeight: 'bold', marginBottom: 20 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  row: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    color: '#888',
    marginBottom: 2,
    textTransform: 'uppercase',
  },
  value: { fontSize: 16, color: '#333' },
  statusBadge: {
    backgroundColor: '#4caf50',
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 14,
    marginTop: 8,
  },
  statusText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  completeBtn: {
    backgroundColor: '#1a73e8',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 24,
  },
  hint: { color: '#888', fontSize: 13, textAlign: 'center', marginTop: 10 },
  completeBtnOff: { backgroundColor: '#b0bec5' },
  completeBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  emptyText: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
    paddingHorizontal: 24,
  },
});
