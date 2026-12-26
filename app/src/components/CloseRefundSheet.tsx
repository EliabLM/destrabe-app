import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { CircleAlert } from 'lucide-react-native';
import {
  REFUND_NOTE_MAX_LENGTH,
  type AdminRefundCaseItem,
} from '@destrabe/shared';
import { closeRefundCase } from '../lib/apiAdmin';
import { caseNumber, refundAmount } from '../lib/refundCase';
import { nextStep } from '../lib/userMessage';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Icon } from './ui/icon';
import { Input } from './ui/input';
import { Sheet } from './ui/sheet';
import { Text } from './ui/text';

interface CloseRefundSheetProps {
  refundCase: AdminRefundCaseItem;
  visible: boolean;
  onCancel: () => void;
  onClosed: (refundCase: AdminRefundCaseItem) => void;
}

export function CloseRefundSheet({
  refundCase,
  visible,
  onCancel,
  onClosed,
}: CloseRefundSheetProps) {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const sending = useRef(false);

  const confirm = async () => {
    if (sending.current) return;
    sending.current = true;
    setSubmitting(true);
    setFailure(null);
    try {
      onClosed(await closeRefundCase(refundCase.id, note.trim()));
    } catch (err: unknown) {
      setFailure(nextStep(err));
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      title={`¿Marcar el caso ${caseNumber(refundCase.id)} como hecho?`}
      onClose={onCancel}
      dismissible={!submitting}
    >
      <Text className="text-neutral-foreground">
        Confirme que ya devolvió{' '}
        <Text className="font-semibold text-neutral-foreground">
          {refundAmount(refundCase)}
        </Text>{' '}
        al cliente. Esta acción no se deshace.
      </Text>
      <View className="gap-1.5">
        <Input
          label="Nota (opcional)"
          value={note}
          onChangeText={setNote}
          maxLength={REFUND_NOTE_MAX_LENGTH}
          multiline
          disabled={submitting}
        />
        <View className="flex-row items-start gap-1.5">
          <Icon
            as={CircleAlert}
            size={16}
            className="text-warning-foreground"
          />
          <Text className="flex-1 text-caption text-warning-foreground">
            No escriba números de cuenta ni datos bancarios.
          </Text>
        </View>
      </View>
      {failure && (
        <Alert variant="danger" title="No pudimos marcarla como hecha.">
          {failure}
        </Alert>
      )}
      <View className="flex-row gap-2">
        <Button
          variant="outline"
          className="flex-1 px-2"
          disabled={submitting}
          onPress={onCancel}
        >
          <Text>Cancelar</Text>
        </Button>
        <Button
          className="flex-1 px-2"
          loading={submitting}
          onPress={() => void confirm()}
        >
          <Text>{submitting ? 'Marcando…' : 'Marcar como hecha'}</Text>
        </Button>
      </View>
    </Sheet>
  );
}
