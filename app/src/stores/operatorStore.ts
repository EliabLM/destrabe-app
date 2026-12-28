import { create } from 'zustand';
import type { VehicleType } from '@destrabe/shared';

interface OperatorState {
  vehicleTypes: VehicleType[] | null;
  notice: string | null;
}

export const operatorStore = create<OperatorState>(() => ({
  vehicleTypes: null,
  notice: null,
}));
