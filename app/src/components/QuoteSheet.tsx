import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Route, Wrench } from 'lucide-react-native';
import {
  NO_SHOW_MARGIN_MINUTES,
  QUOTE_AMOUNT_MAX_COP,
  QUOTE_AMOUNT_MIN_COP,
  QUOTE_ARRIVAL_MAX_MINUTES,
  QUOTE_ARRIVAL_MIN_MINUTES,
  type QuoteEstimate,
} from '@destrabe/shared';
import { createQuote, estimateQuote } from '../lib/apiQuotes';
import { formatCop, formatKm } from '../lib/format';
import {
  amountRangeMessage,
  digitsOnly,
  isOperatorNotAvailable,
  MINUTES_MISSING_MESSAGE,
  minutesRangeMessage,
  parseAmount,
} from '../lib/quoteAmount';
import { serviceTypeLabel } from '../lib/status';
import { vehicleLabel, vehicleOption } from '../lib/vehicle';
import { errorCode, nextStep } from '../lib/userMessage';
import type { ServiceItem } from '../stores/servicesStore';
import { Alert } from './ui/alert';
import { AlertDialog } from './ui/alert-dialog';
import { Button } from './ui/button';
import { Icon } from './ui/icon';
import { Input } from './ui/input';
import { Sheet } from './ui/sheet';
import { Text } from './ui/text';

const ESTIMATE_DELAY_MS = 300;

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

  return result && result.amount === amount ? result.estimate : undefined;
}

function EstimateRow({ label, value }: { label: string; value?: number }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className="text-body-sm text-muted-foreground">{label}</Text>
      <Text className="font-semibold text-body-sm">
        {value === undefined ? '—' : formatCop(value)}
      </Text>
    </View>
  );
}

function estimateNote(amount: number | null, estimate?: QuoteEstimate) {
  if (amount === null) return 'Escriba el importe para ver lo que recibe.';
  if (!estimate) return 'Calculando lo que recibe…';
  const percent = Math.round((estimate.commission * 100) / estimate.amount);
  return `La comisión (${percent} %) la paga el cliente por la app. Lo demás se lo paga a usted directo.`;
}

function Estimate({ amount }: { amount: number | null }) {
  const estimate = useEstimate(amount);
  if (estimate === null) {
    return (
      <Alert variant="danger" title="No pudimos calcular cuánto recibe.">
        Puede enviar su cotización o cambiar el importe para calcular de nuevo.
      </Alert>
    );
  }
  return (
    <View className="gap-2 rounded-md bg-muted p-3.5">
      <EstimateRow label="Comisión" value={estimate?.commission} />
      <EstimateRow
        label="Recibe del cliente"
        value={estimate?.operatorAmount}
      />
      <Text className="text-caption text-muted-foreground">
        {estimateNote(amount, estimate)}
      </Text>
    </View>
  );
}

interface QuoteSheetProps {
  service: ServiceItem;
  onClose: () => void;
  onSent: (replaced: boolean) => void;
  onGoToAvailability: () => void;
  onGoToVehicles: () => void;
}

export function QuoteSheet({
  service,
  onClose,
  onSent,
  onGoToAvailability,
  onGoToVehicles,
}: QuoteSheetProps) {
  const [amount, setAmount] = useState('');
  const [minutes, setMinutes] = useState('');
  const [minutesTouched, setMinutesTouched] = useState(false);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [notAvailable, setNotAvailable] = useState(false);
  const [notCarried, setNotCarried] = useState(false);
  const sending = useRef(false);

  const value = parseAmount(amount);
  const rangeError = value === null ? null : amountRangeMessage(value);
  const validAmount = rangeError ? null : value;
  const arrival = minutes ? Number(minutes) : null;
  const missingArrival = minutesTouched ? MINUTES_MISSING_MESSAGE : null;
  const arrivalError =
    arrival === null ? missingArrival : minutesRangeMessage(arrival);
  const validArrival = arrivalError ? null : arrival;

  const handleSend = async () => {
    if (validAmount === null || validArrival === null || sending.current) {
      return;
    }
    sending.current = true;
    setSubmitting(true);
    setFailure(null);
    try {
      const { replaced } = await createQuote(service.id, {
        amount: validAmount,
        estimatedMinutes: validArrival,
        note: note.trim() || undefined,
      });
      onSent(replaced);
    } catch (err: unknown) {
      if (isOperatorNotAvailable(err)) setNotAvailable(true);
      else if (errorCode(err) === 'VEHICLE_TYPE_NOT_CARRIED') {
        setNotCarried(true);
      } else setFailure(nextStep(err));
      sending.current = false;
      setSubmitting(false);
    }
  };

  return (
    <>
      <Sheet
        visible={!notAvailable && !notCarried}
        title="Cotizar servicio"
        onClose={onClose}
        dismissible={!submitting}
      >
        <View className="flex-row items-center gap-1.5">
          <Icon
            as={service.type === 'BREAKDOWN' ? Wrench : Route}
            size={16}
            className="text-muted-foreground"
          />
          <Text className="text-body-sm text-muted-foreground">
            {[
              serviceTypeLabel(service.type),
              vehicleLabel(service.vehicleType, service.vehicleDescription),
              service.distanceMeters == null
                ? null
                : service.distanceKind === 'ROAD'
                  ? formatKm(service.distanceMeters)
                  : `${formatKm(service.distanceMeters)} en línea recta`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <Input
          label="Importe *"
          prefix="$"
          help={`Pesos colombianos, sin centavos. Entre ${formatCop(QUOTE_AMOUNT_MIN_COP)} y ${formatCop(QUOTE_AMOUNT_MAX_COP)}.`}
          error={rangeError}
          placeholder="0"
          value={value === null ? '' : formatCop(value).slice(1)}
          onChangeText={(text) => setAmount(digitsOnly(text).slice(0, 8))}
          keyboardType="number-pad"
          disabled={submitting}
        />
        {!rangeError && <Estimate amount={validAmount} />}
        <Input
          label="Minutos estimados de llegada *"
          help={`Entre ${QUOTE_ARRIVAL_MIN_MINUTES} y ${QUOTE_ARRIVAL_MAX_MINUTES}, desde que el cliente paga la reserva. Si no llega, el cliente podrá reportarlo ${NO_SHOW_MARGIN_MINUTES} minutos después de ese tiempo.`}
          error={arrivalError}
          placeholder="Ej.: 25"
          value={minutes}
          onBlur={() => setMinutesTouched(true)}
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
            disabled={validAmount === null || validArrival === null}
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
      <AlertDialog
        visible={notCarried}
        title="No carga este tipo de vehículo"
        description={
          <>
            Esta solicitud es de{' '}
            <Text className="font-semibold">
              {vehicleOption(service.vehicleType)?.label ?? 'un tipo'}
            </Text>{' '}
            y no está en sus vehículos que carga. Si ya puede cargarlo, cámbielo
            en Cuenta y vuelva a cotizar.
          </>
        }
        confirmLabel="Ir a vehículos que carga"
        confirmVariant="asfalto"
        onConfirm={onGoToVehicles}
        cancelLabel="Volver"
        onCancel={() => setNotCarried(false)}
      />
    </>
  );
}
