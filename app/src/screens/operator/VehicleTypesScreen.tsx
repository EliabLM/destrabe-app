import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Info } from 'lucide-react-native';
import type { VehicleType } from '@destrabe/shared';
import { VehicleTypesPicker } from '../../components/VehicleTypesPicker';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Icon } from '../../components/ui/icon';
import { SkeletonCard } from '../../components/ui/skeleton';
import { Text } from '../../components/ui/text';
import { getMe, updateVehicleTypes } from '../../lib/apiMe';
import { nextStep } from '../../lib/userMessage';
import { NO_VEHICLE_TYPES, vehicleTypesSaved } from '../../lib/vehicle';
import { operatorStore } from '../../stores/operatorStore';

export default function VehicleTypesScreen() {
  const navigation = useNavigation();
  const stored = operatorStore((s) => s.vehicleTypes);
  const [selected, setSelected] = useState<VehicleType[] | null>(stored);
  const [loadFailure, setLoadFailure] = useState<unknown>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const sending = useRef(false);

  const load = useCallback(() => {
    setLoadFailure(null);
    getMe()
      .then(({ operatorProfile }) => {
        const types = operatorProfile?.vehicleTypes ?? [];
        operatorStore.setState({ vehicleTypes: types });
        setSelected((current) => current ?? types);
      })
      .catch(setLoadFailure);
  }, []);
  useEffect(load, [load]);

  const empty = selected !== null && selected.length === 0;

  const save = async () => {
    if (!selected || empty || sending.current) return;
    sending.current = true;
    setSaving(true);
    setFailure(null);
    try {
      const saved = await updateVehicleTypes(selected);
      operatorStore.setState({
        vehicleTypes: saved,
        notice: vehicleTypesSaved(saved.length),
      });
      navigation.goBack();
    } catch (err: unknown) {
      setFailure(nextStep(err));
      sending.current = false;
      setSaving(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <Text className="text-body-sm text-muted-foreground">
          Solo recibe solicitudes de los tipos marcados. Las solicitudes viejas,
          sin tipo, le llegan igual.
        </Text>
        {selected ? (
          <VehicleTypesPicker
            value={selected}
            onValueChange={setSelected}
            error={empty ? NO_VEHICLE_TYPES : null}
            disabled={saving}
          />
        ) : loadFailure ? (
          <Alert
            variant="danger"
            title="No pudimos cargar sus vehículos."
            actionLabel="Reintentar"
            onAction={load}
          >
            {nextStep(loadFailure)}
          </Alert>
        ) : (
          <SkeletonCard />
        )}
        <View className="flex-row gap-3 rounded-md bg-muted p-3.5">
          <Icon as={Info} size={20} />
          <Text className="flex-1 text-body-sm">
            Cambiar la lista no afecta las cotizaciones que ya envió ni sus
            servicios asignados.
          </Text>
        </View>
      </ScrollView>
      <View className="gap-2 border-t border-border bg-card p-4">
        {failure && (
          <Alert variant="danger" title="No se guardó la lista.">
            {failure}
          </Alert>
        )}
        <Button
          size="lg"
          loading={saving}
          disabled={!selected || empty}
          onPress={() => void save()}
        >
          <Text>{saving ? 'Guardando…' : 'Guardar'}</Text>
        </Button>
      </View>
    </View>
  );
}
