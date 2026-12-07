// Cotizar sin salir de la lista (#137): hoja inferior del Design.
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { QuoteEstimate } from '@destrabe/shared';
import { createQuote, estimateQuote } from '../lib/apiQuotes';
import { formatCop } from '../lib/format';
import {
  amountRangeMessage,
  digitsOnly,
  isOperatorNotAvailable,
  parseAmount,
} from '../lib/quoteAmount';
import { serviceTypeLabel } from '../lib/status';
import { nextStep } from '../lib/userMessage';
import type { ServiceItem } from '../stores/servicesStore';
import { Alert } from './ui/alert';
import { AlertDialog } from './ui/alert-dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Sheet } from './ui/sheet';
import { Text } from './ui/text';

/** Espera tras la última tecla antes de pedir el estimado. */
const ESTIMATE_DELAY_MS = 300;

/**
 * Estimado del backend para `amount`: `undefined` mientras llega y `null` si no
 * se pudo calcular.
 */
function useEstimate(amount: number | null) {
  const [result, setResult] = useState<{
    amount: number;
    estimate: QuoteEstimate | null;
  }>();

  useEffect(() => {
    if (amount === null) return;
    let stale = false;
    const done = (estimate: QuoteEstimate | null) => {
      if (!stale) setResult({ amount, estimate });
    };
    const timer = setTimeout(() => {
      estimateQuote(amount).then(done, () => done(null));
    }, ESTIMATE_DELAY_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [amount]);

  // Nunca se muestra el estimado de un importe que ya cambió.
  return result && result.amount === amount ? result.estimate : undefined;
}

function Estimate({ amount }: { amount: number }) {
  const estimate = useEstimate(amount);
  if (estimate === null) {
    return (
      <Alert variant="danger" title="No pudimos calcular cuánto recibe.">
        Puede enviar su cotización o cambiar el importe para calcular de nuevo.
      </Alert>
    );
  }
  return (
    <View className="gap-0.5 rounded-md bg-muted p-3.5">
      {estimate ? (
        <>
          <Text className="text-caption text-muted-foreground">
            Usted recibe
          </Text>
          <Text className="font-heading text-amount">
            {formatCop(estimate.operatorAmount)}
          </Text>
          <Text className="text-caption text-muted-foreground">
            {`Total para el cliente ${formatCop(estimate.amount)} · Comisión ${formatCop(estimate.commission)}`}
          </Text>
        </>
      ) : (
        <Text className="text-body-sm text-muted-foreground">
          Calculando lo que recibe…
        </Text>
      )}
    </View>
  );
}

interface QuoteSheetProps {
  service: ServiceItem;
  onClose: () => void;
  onSent: (replaced: boolean) => void;
  onGoToAvailability: () => void;
}

export function QuoteSheet({
  service,
  onClose,
  onSent,
  onGoToAvailability,
}: QuoteSheetProps) {
  const [amount, setAmount] = useState('');
  const [minutes, setMinutes] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [notAvailable, setNotAvailable] = useState(false);
  // Corta un segundo toque que llegue antes de redibujar el botón.
  const sending = useRef(false);

  const value = parseAmount(amount);
  const rangeError = value === null ? null : amountRangeMessage(value);
  const validAmount = rangeError ? null : value;

  const handleSend = async () => {
    if (validAmount === null || sending.current) return;
    sending.current = true;
    setSubmitting(true);
    setFailure(null);
    try {
      const { replaced } = await createQuote(service.id, {
        amount: validAmount,
        estimatedMinutes: Number(minutes) || undefined,
        note: note.trim() || undefined,
      });
      onSent(replaced);
    } catch (err: unknown) {
      if (isOperatorNotAvailable(err)) setNotAvailable(true);
      else setFailure(nextStep(err));
      sending.current = false;
      setSubmitting(false);
    }
  };

  return (
    <>
      <Sheet
        visible={!notAvailable}
        title="Cotizar servicio"
        onClose={onClose}
        dismissible={!submitting}
      >
        <Text className="text-body-sm text-muted-foreground">
          {`${serviceTypeLabel(service.type)} · ${service.originLat.toFixed(4)}, ${service.originLng.toFixed(4)}`}
        </Text>
        <Input
          label="Importe *"
          prefix="$"
          help="Pesos colombianos, sin centavos. Entre $10.000 y $2.000.000."
          error={rangeError}
          value={value === null ? '' : formatCop(value).slice(1)}
          onChangeText={(text) => setAmount(digitsOnly(text).slice(0, 8))}
          keyboardType="number-pad"
          disabled={submitting}
        />
        {validAmount !== null && <Estimate amount={validAmount} />}
        <Input
          label="Minutos estimados de llegada"
          value={minutes}
          onChangeText={(text) => setMinutes(digitsOnly(text).slice(0, 4))}
          keyboardType="number-pad"
          disabled={submitting}
        />
        <Input
          label="Nota para el cliente (opcional)"
          value={note}
          onChangeText={setNote}
          maxLength={500}
          multiline
          disabled={submitting}
        />
        {failure && (
          <Alert variant="danger" title="No se envió su cotización.">
            {failure}
          </Alert>
        )}
        <View className="flex-row gap-2">
          <Button
            variant="outline"
            className="flex-1"
            disabled={submitting}
            onPress={onClose}
          >
            <Text>Cancelar</Text>
          </Button>
          <Button
            className="flex-1"
            loading={submitting}
            disabled={validAmount === null}
            onPress={() => void handleSend()}
          >
            <Text>{submitting ? 'Enviando…' : 'Enviar cotización'}</Text>
          </Button>
        </View>
      </Sheet>
      <AlertDialog
        visible={notAvailable}
        title="Póngase disponible para cotizar"
        description="Debe estar disponible para enviar cotizaciones."
        confirmLabel="Ir a Disponibilidad"
        confirmVariant="default"
        onConfirm={onGoToAvailability}
        cancelLabel="Ahora no"
        onCancel={() => setNotAvailable(false)}
      />
    </>
  );
}
