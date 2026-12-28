import {
  Bus,
  BusFront,
  Car,
  CarFront,
  Motorbike,
  Van,
  type LucideIcon,
} from 'lucide-react-native';
import { VehicleType } from '@destrabe/shared';

export interface VehicleOption {
  value: VehicleType;
  label: string;
  hint?: string;
  icon: LucideIcon;
}

export const VEHICLE_OPTIONS: readonly VehicleOption[] = [
  {
    value: VehicleType.MOTORCYCLE,
    label: 'Moto',
    hint: 'Incluye motocarro y cuatrimoto',
    icon: Motorbike,
  },
  { value: VehicleType.CAR, label: 'Automóvil', icon: Car },
  {
    value: VehicleType.PICKUP_SUV,
    label: 'Camioneta o SUV',
    hint: 'Incluye campero y picó',
    icon: CarFront,
  },
  { value: VehicleType.VAN, label: 'Van o microbús', icon: Van },
  { value: VehicleType.TRUCK_BUS, label: 'Camión o bus', icon: Bus },
];

export const VEHICLE_UNSPECIFIED = 'Vehículo sin especificar';
export const VEHICLE_UNSPECIFIED_ICON: LucideIcon = BusFront;

export function vehicleOption(type: string | null | undefined) {
  return VEHICLE_OPTIONS.find((option) => option.value === type);
}

export function vehicleLabel(
  type: string | null | undefined,
  description: string | null | undefined,
): string {
  const label = vehicleOption(type)?.label;
  const text = description?.trim();
  if (label && text) return `${label} · ${text}`;
  return label ?? (text || VEHICLE_UNSPECIFIED);
}

export interface VehicleDraft {
  type: VehicleType | null;
  description: string;
}

export interface VehicleMissing {
  type: string | null;
  description: string | null;
  summary: string | null;
}

export function vehicleMissing(draft: VehicleDraft): VehicleMissing {
  const type = draft.type ? null : 'Elija el tipo de vehículo.';
  const description = draft.description.trim()
    ? null
    : 'Escriba la marca y la línea, por ejemplo «Renault Logan».';
  const names = [
    type && 'el tipo de vehículo',
    description && 'la marca y línea',
  ].filter(Boolean);
  const summary =
    names.length === 2
      ? `Faltan 2 datos: ${names.join(' y ')}.`
      : names.length === 1
        ? `Falta 1 dato: ${names[0]}.`
        : null;
  return { type, description, summary };
}

export function sortedVehicleTypes(
  types: readonly VehicleType[],
): VehicleType[] {
  return VEHICLE_OPTIONS.map((option) => option.value).filter((value) =>
    types.includes(value),
  );
}

export function vehicleTypeLabels(types: readonly VehicleType[]): string[] {
  return sortedVehicleTypes(types).map((type) => vehicleOption(type)!.label);
}

export const NO_VEHICLE_TYPES = 'Marque al menos un tipo de vehículo.';

export function vehicleTypesSaved(count: number): string {
  return count === 1
    ? 'Listo. Recibirá solicitudes de 1 tipo de vehículo.'
    : `Listo. Recibirá solicitudes de ${count} tipos de vehículo.`;
}
