import { VehicleType } from '@destrabe/shared';
import { prisma } from '../lib/prisma';

export const ALL_VEHICLE_TYPES: string[] = Object.values(VehicleType);

export function receivesVehicle(
  carried: readonly string[],
  vehicleType: string | null | undefined,
): boolean {
  return !vehicleType || carried.includes(vehicleType);
}

export interface OperatorViewer {
  id: string;
  receives: boolean;
}

export async function findOperatorViewer(
  userId: string,
  service: { id: string; vehicleType: string | null },
): Promise<OperatorViewer | null> {
  const profile = await prisma.operatorProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      vehicleTypes: true,
      quotes: { where: { serviceId: service.id }, select: { id: true } },
    },
  });
  if (!profile) return null;
  return {
    id: profile.id,
    receives:
      receivesVehicle(profile.vehicleTypes, service.vehicleType) ||
      profile.quotes.length > 0,
  };
}
