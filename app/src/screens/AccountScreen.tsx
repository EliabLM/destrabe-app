import React, { useCallback, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Banknote,
  Camera,
  ChevronRight,
  ExternalLink,
  FileText,
  KeyRound,
  LogOut,
  ShieldCheck,
  Trash2,
  Truck,
  User,
  type LucideIcon,
} from 'lucide-react-native';
import { UserRole, type LegalDocSlug } from '@destrabe/shared';
import { Alert } from '../components/ui/alert';
import { AlertDialog } from '../components/ui/alert-dialog';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Icon } from '../components/ui/icon';
import { Text } from '../components/ui/text';
import { deleteAccount, getMe } from '../lib/apiMe';
import { legalUrl } from '../lib/legal';
import { formatCop } from '../lib/format';
import { displayMobile } from '../lib/phone';
import { cn } from '../lib/utils';
import type { ClientStackParamList } from '../navigation/ClientStack';
import type { OperatorAccountStackParamList } from '../navigation/OperatorAccountStack';
import { usePhotoConfig } from '../lib/usePhotoConfig';
import { authStore } from '../stores/authStore';
import { operatorStore } from '../stores/operatorStore';
import { vehicleTypeLabels } from '../lib/vehicle';
import { Toast } from '../components/ui/toast';

const DELETE_FAILED = 'No pudimos eliminar la cuenta.';
const ACTIVE_SERVICE =
  'Tiene un servicio activo o por confirmar. Termínelo o cancélelo antes de eliminar su cuenta.';

function pendingRefund(amount: number): string {
  const owed = amount > 0 ? ` de ${formatCop(amount)}` : '';
  return `Tiene una devolución pendiente${owed}. Podrá eliminar su cuenta cuando se la hayamos devuelto.`;
}

function openLegal(slug: LegalDocSlug) {
  const base = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
  void Linking.openURL(legalUrl(base, slug));
}

function Row({
  icon,
  label,
  detail,
  trailing,
  disabled,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  detail?: string | null;
  trailing?: LucideIcon;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="button"
      accessibilityLabel={label}
      accessibilityHint={detail ?? undefined}
      disabled={disabled}
      accessibilityState={{ disabled: Boolean(disabled) }}
      onPress={onPress}
      className="min-h-14 flex-row items-center gap-3 px-4 active:bg-muted"
    >
      <Icon as={icon} />
      <View className="flex-1 py-2">
        <Text className={cn(disabled && 'text-disabled-foreground')}>
          {label}
        </Text>
        {detail && (
          <Text className="text-body-sm text-muted-foreground">{detail}</Text>
        )}
      </View>
      {trailing && (
        <Icon as={trailing} size={18} className="text-muted-foreground" />
      )}
    </Pressable>
  );
}

function useOperatorProfile(isOperator: boolean) {
  const [vehicle, setVehicle] = useState<string | null>(null);
  const [hasPhoto, setHasPhoto] = useState(false);
  const loaded = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!isOperator) return;
      getMe()
        .then(({ operatorProfile }) => {
          if (!operatorProfile) return;
          const { truckType, licensePlate, vehicleTypes } = operatorProfile;
          if (vehicleTypes && !loaded.current) {
            operatorStore.setState({ vehicleTypes });
          }
          loaded.current = true;
          setVehicle([truckType, licensePlate].filter(Boolean).join(' · '));
          setHasPhoto(Boolean(operatorProfile.hasPhoto));
        })
        .catch(() => {});
    }, [isOperator]),
  );
  return { vehicle, hasPhoto };
}

export default function AccountScreen() {
  const phone = authStore((s) => s.user?.phone);
  const isOperator = authStore((s) => s.user?.role === UserRole.OPERATOR);
  const { vehicle, hasPhoto } = useOperatorProfile(isOperator);
  const photos = usePhotoConfig(isOperator);
  const navigation =
    useNavigation<
      NativeStackNavigationProp<
        ClientStackParamList & OperatorAccountStackParamList
      >
    >();
  const vehicleTypes = operatorStore((s) => s.vehicleTypes);
  const notice = operatorStore((s) => s.notice);
  const [dialog, setDialog] = useState<
    'logout' | 'delete' | 'active' | 'refund' | null
  >(null);
  const [owed, setOwed] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const close = () => setDialog(null);
  const openRefunds = () => {
    close();
    navigation.navigate('Refunds');
  };

  const doDelete = async () => {
    close();
    setFailure(null);
    setDeleting(true);
    try {
      await deleteAccount();
      await authStore.getState().clearLocalSession();
    } catch (err: unknown) {
      const { response } = (err ?? {}) as {
        response?: {
          status?: number;
          data?: { code?: string; amount?: number };
        };
      };
      if (response?.status === 409) {
        setOwed(response.data?.amount ?? 0);
        setDialog(
          response.data?.code === 'PENDING_REFUND' ? 'refund' : 'active',
        );
      } else {
        setFailure(
          response
            ? `${DELETE_FAILED} Inténtelo de nuevo en unos minutos.`
            : `${DELETE_FAILED} Revise su internet e inténtelo de nuevo.`,
        );
      }
      setDeleting(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerClassName="grow gap-4 p-4">
        <Card className="flex-row items-center gap-3.5">
          <View
            className={cn(
              'size-[52px] items-center justify-center rounded-full',
              isOperator ? 'bg-info' : 'bg-secondary',
            )}
          >
            <Icon
              as={isOperator ? Truck : User}
              size={26}
              className={isOperator ? 'text-info-foreground' : undefined}
            />
          </View>
          <View className="flex-1">
            {phone && (
              <Text className="font-semibold text-h3">
                {displayMobile(phone)}
              </Text>
            )}
            <Text className="text-body-sm text-muted-foreground">
              {isOperator
                ? ['Operador', vehicle].filter(Boolean).join(' · ')
                : 'Cliente'}
            </Text>
          </View>
        </Card>

        {isOperator && (
          <View className="overflow-hidden rounded-lg border border-border bg-card">
            <Row
              icon={Truck}
              label="Vehículos que carga"
              detail={
                vehicleTypes && vehicleTypeLabels(vehicleTypes).join(', ')
              }
              trailing={ChevronRight}
              disabled={deleting}
              onPress={() => navigation.navigate('VehicleTypes')}
            />
          </View>
        )}

        <View className="overflow-hidden rounded-lg border border-border bg-card">
          {isOperator && photos && (
            <Row
              icon={Camera}
              label="Foto de la grúa"
              detail={hasPhoto ? 'Con foto' : 'Sin foto'}
              trailing={ChevronRight}
              disabled={deleting}
              onPress={() => navigation.navigate('OperatorPhoto')}
            />
          )}
          {!isOperator && (
            <Row
              icon={KeyRound}
              label="Ser operador"
              trailing={ChevronRight}
              disabled={deleting}
              onPress={() => navigation.navigate('OperatorInvitation')}
            />
          )}
          <Row
            icon={Banknote}
            label="Mis devoluciones"
            trailing={ChevronRight}
            disabled={deleting}
            onPress={openRefunds}
          />
          <Row
            icon={FileText}
            label="Términos de uso"
            trailing={ExternalLink}
            onPress={() => openLegal('terminos')}
          />
          <Row
            icon={ShieldCheck}
            label="Aviso de privacidad"
            trailing={ExternalLink}
            onPress={() => openLegal('privacidad')}
          />
        </View>

        <View className="overflow-hidden rounded-lg border border-border bg-card">
          <Row
            icon={LogOut}
            label="Cerrar sesión"
            disabled={deleting}
            onPress={() => setDialog('logout')}
          />
        </View>

        <View className="flex-1" />
        {failure && (
          <Alert
            variant="danger"
            actionLabel="Reintentar"
            onAction={() => setDialog('delete')}
          >
            {failure}
          </Alert>
        )}
        <Button
          variant="destructive-outline"
          loading={deleting}
          onPress={() => setDialog('delete')}
        >
          {!deleting && (
            <Icon as={Trash2} size={18} className="text-danger-foreground" />
          )}
          <Text>{deleting ? 'Eliminando cuenta…' : 'Eliminar mi cuenta'}</Text>
        </Button>
        <Text className="text-center text-caption text-muted-foreground">
          Borra sus datos personales. Los servicios y pagos se conservan sin sus
          datos.
        </Text>
      </ScrollView>

      <Toast
        message={notice}
        onDismiss={() => operatorStore.setState({ notice: null })}
      />
      <AlertDialog
        visible={dialog === 'logout'}
        title="¿Cerrar sesión?"
        description="Para volver a entrar le pediremos un código nuevo por SMS."
        confirmLabel="Cerrar sesión"
        onConfirm={() => {
          close();
          void authStore.getState().logout();
        }}
        onCancel={close}
      />
      <AlertDialog
        visible={dialog === 'delete'}
        title="¿Eliminar su cuenta?"
        description={
          <>
            Se borran su teléfono, su nombre y sus ubicaciones, y se cierra su
            sesión. Los servicios y pagos se conservan sin sus datos.{' '}
            <Text className="font-semibold">No se puede deshacer.</Text>
          </>
        }
        confirmLabel="Eliminar mi cuenta"
        confirmVariant="destructive"
        onConfirm={() => void doDelete()}
        onCancel={close}
      />
      <AlertDialog
        visible={dialog === 'active'}
        title="Todavía no puede eliminar su cuenta"
        description={ACTIVE_SERVICE}
        confirmLabel="Entendido"
        onConfirm={close}
      />
      <AlertDialog
        visible={dialog === 'refund'}
        title="Todavía no puede eliminar su cuenta"
        description={pendingRefund(owed)}
        confirmLabel="Entendido"
        cancelLabel="Ver mis devoluciones"
        onConfirm={close}
        onCancel={openRefunds}
        onDismiss={close}
      />
    </View>
  );
}
