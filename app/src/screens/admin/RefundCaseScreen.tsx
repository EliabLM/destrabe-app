import React, { useLayoutEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Copy, Phone } from 'lucide-react-native';
import type { AdminRefundCaseItem } from '@destrabe/shared';
import { CloseRefundSheet } from '../../components/CloseRefundSheet';
import { Footer } from '../../components/Footer';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Icon } from '../../components/ui/icon';
import { StatusBadge } from '../../components/ui/status-badge';
import { Text } from '../../components/ui/text';
import { Toast } from '../../components/ui/toast';
import { copyText } from '../../lib/clipboard';
import { formatDayTime } from '../../lib/format';
import { formatMobile, mobileDigits } from '../../lib/phone';
import {
  REFUND_REASON_DETAIL,
  caseNumber,
  isOverdue,
  onDay,
  refundAmount,
  refundBadge,
} from '../../lib/refundCase';
import { cn } from '../../lib/utils';
import type { AdminStackParamList } from '../../navigation/AdminStack';
import { authStore } from '../../stores/authStore';

type Nav = NativeStackNavigationProp<AdminStackParamList, 'RefundCase'>;
type Route = RouteProp<AdminStackParamList, 'RefundCase'>;

const times = (count: number) => `${count} ${count === 1 ? 'vez' : 'veces'}`;

function Field({
  label,
  last,
  children,
}: {
  label: string;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View className={cn('gap-0.5', !last && 'border-b border-border pb-2.5')}>
      <Text className="font-medium text-caption text-muted-foreground">
        {label}
      </Text>
      {children}
    </View>
  );
}

function Code({
  className,
  children,
}: {
  className: string;
  children: string;
}) {
  return (
    <Text
      selectable
      className={className}
      style={{ fontVariant: ['no-contextual'] }}
    >
      {children}
    </Text>
  );
}

function Overline({ children }: { children: string }) {
  return (
    <Text
      role="heading"
      className="font-semibold text-overline uppercase text-muted-foreground"
    >
      {children}
    </Text>
  );
}

function Summary({ item }: { item: AdminRefundCaseItem }) {
  const overdue = isOverdue(item);
  return (
    <Card>
      <Field label="Valor">
        <Text className="font-heading-black text-h1">{refundAmount(item)}</Text>
      </Field>
      <Field label="Motivo">
        <Text>{REFUND_REASON_DETAIL[item.reason]}</Text>
      </Field>
      <Field label="Pedida">
        <Text>{formatDayTime(item.createdAt)}</Text>
      </Field>
      {item.status === 'PENDING' && (
        <Field label="Plazo">
          <Text
            className={cn(overdue && 'font-semibold text-danger-foreground')}
          >
            {overdue
              ? `Vencía ${onDay(item.dueDate)}: pasó el plazo`
              : `Vence ${onDay(item.dueDate)}`}
          </Text>
        </Field>
      )}
      {item.closedAt && (
        <Field label="Hecha">
          <Text>{formatDayTime(item.closedAt)}</Text>
        </Field>
      )}
      {item.note && (
        <Field label="Nota">
          <Text>{item.note}</Text>
        </Field>
      )}
      <Field label="Número del caso" last>
        <Code className="text-body-sm">{item.id}</Code>
      </Field>
    </Card>
  );
}

function Client({ item }: { item: AdminRefundCaseItem }) {
  const { clientPhone, clientReports, operatorReports, reason } = item;
  const [callFailed, setCallFailed] = useState(false);

  const call = async () => {
    setCallFailed(false);
    try {
      await Linking.openURL(`tel:${clientPhone}`);
    } catch {
      setCallFailed(true);
    }
  };

  return (
    <Card>
      <Overline>Cliente</Overline>
      <View className="flex-row items-center justify-between gap-3">
        <Text selectable className="flex-1">
          {clientPhone
            ? formatMobile(mobileDigits(clientPhone))
            : 'Sin teléfono'}
        </Text>
        {clientPhone && (
          <Button variant="asfalto" size="sm" onPress={() => void call()}>
            <Icon as={Phone} size={18} className="text-card" />
            <Text>Llamar</Text>
          </Button>
        )}
      </View>
      {callFailed && (
        <Alert variant="danger">
          No pudimos abrir el teléfono. Marque el número que aparece arriba.
        </Alert>
      )}
      <Text className="font-medium text-caption text-muted-foreground">
        {`Ha reportado a operadores ${times(clientReports)}.`}
      </Text>
      {reason === 'OPERATOR_NO_SHOW' && operatorReports !== null && (
        <Text className="font-medium text-caption text-muted-foreground">
          {`Al operador lo han reportado ${times(operatorReports)}.`}
        </Text>
      )}
    </Card>
  );
}

function WompiReference({
  item: { reference, transactionId },
  onCopied,
}: {
  item: AdminRefundCaseItem;
  onCopied: () => void;
}) {
  const [copyFailed, setCopyFailed] = useState(false);

  const copy = async (text: string) => {
    const copied = await copyText(text);
    setCopyFailed(!copied);
    if (copied) onCopied();
  };

  return (
    <Card>
      <Overline>Referencia de Wompi</Overline>
      <View className="flex-row items-center justify-between gap-3">
        <Code className="flex-1 text-body-sm">
          {reference ?? 'Sin referencia'}
        </Code>
        {reference && (
          <Button
            variant="outline"
            size="sm"
            onPress={() => void copy(reference)}
          >
            <Icon as={Copy} size={18} />
            <Text>Copiar</Text>
          </Button>
        )}
      </View>
      {copyFailed && (
        <Alert variant="danger">
          No pudimos copiarla. Mantenga presionada la referencia para copiarla.
        </Alert>
      )}
      {transactionId && (
        <Code className="font-medium text-caption text-muted-foreground">
          {`Transacción ${transactionId}`}
        </Code>
      )}
    </Card>
  );
}

export default function RefundCaseScreen() {
  const nav = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const adminId = authStore((s) => s.user?.id);
  const [item, setItem] = useState(params.refundCase);
  const [confirming, setConfirming] = useState(false);
  const [closedByOther, setClosedByOther] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const badge = refundBadge(item);

  useLayoutEffect(() => {
    nav.setOptions({
      title: `Caso ${caseNumber(item.id)}`,
      headerRight: () => (
        <View>
          <StatusBadge kind="refund" status={badge} />
        </View>
      ),
    });
  }, [nav, item.id, badge]);

  const handleClosed = (closed: AdminRefundCaseItem) => {
    const mine = closed.closedBy?.id === adminId;
    setItem(closed);
    setConfirming(false);
    setClosedByOther(!mine);
    if (mine) setToast('Devolución marcada como hecha.');
  };

  return (
    <SafeAreaView
      edges={['bottom', 'left', 'right']}
      className="flex-1 bg-background"
    >
      <View className="flex-1">
        <ScrollView contentContainerClassName="gap-3 p-5">
          {closedByOther && (
            <Alert variant="info">
              Otro administrador ya la había marcado como hecha. Su nota no se
              guardó.
            </Alert>
          )}
          <Summary item={item} />
          <Client item={item} />
          <WompiReference
            item={item}
            onCopied={() => setToast('Referencia copiada.')}
          />
        </ScrollView>
        <Toast message={toast} onDismiss={() => setToast(null)} />
      </View>
      {item.status === 'PENDING' && (
        <Footer>
          <Button size="lg" onPress={() => setConfirming(true)}>
            <Text>Marcar como hecha</Text>
          </Button>
        </Footer>
      )}
      <CloseRefundSheet
        refundCase={item}
        visible={confirming}
        onCancel={() => setConfirming(false)}
        onClosed={handleClosed}
      />
    </SafeAreaView>
  );
}
