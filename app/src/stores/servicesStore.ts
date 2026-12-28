import type { ServiceRefundCase } from '@destrabe/shared';
import { create } from 'zustand';

export interface ServiceItem {
  id: string;
  type: string;
  status: string;
  originLat: number;
  originLng: number;
  destLat?: number | null;
  destLng?: number | null;
  originReference?: string | null;
  destReference?: string | null;
  distanceMeters?: number | null;
  distanceKind?: 'ROAD' | 'STRAIGHT_LINE' | null;
  description?: string | null;
  vehicleType?: string | null;
  vehicleDescription?: string | null;
  photos?: { id: string }[];
  expiresAt?: string;
  acceptedQuoteId?: string | null;
  quoteCount?: number | null;
  createdAt?: string;
  operator?: {
    id?: string;
    hasPhoto?: boolean;
    photoVersion?: string | null;
    name: string | null;
    truckType: string;
    phoneNumber?: string | null;
    licensePlate?: string;
  } | null;
  payment?: {
    id: string;
    status: string;
    amount: number;
    commission: number;
    operatorAmount: number;
    dueAt?: string | null;
  } | null;
  refund?: { amount: number; late: boolean } | null;
  refundCases?: ServiceRefundCase[];
  cancelledBy?: string | null;
  noShowReport?: { createdAt: string } | null;
  paymentDueAt?: string | null;
}

export interface ServicesState {
  myServices: ServiceItem[];
  activeService: ServiceItem | null;
  setMyServices: (services: ServiceItem[]) => void;
  setActiveService: (service: ServiceItem | null) => void;
  addService: (service: ServiceItem) => void;
}

export const servicesStore = create<ServicesState>((set) => ({
  myServices: [],
  activeService: null,

  setMyServices: (services: ServiceItem[]) => set({ myServices: services }),

  setActiveService: (service: ServiceItem | null) =>
    set({ activeService: service }),

  addService: (service: ServiceItem) =>
    set((state) => ({ myServices: [...state.myServices, service] })),
}));
