export enum ServiceStatus {
  PENDING = 'PENDING',
  QUOTED = 'QUOTED',
  AWAITING_PAYMENT = 'AWAITING_PAYMENT',
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum ServiceType {
  BREAKDOWN = 'BREAKDOWN',
  TRANSFER = 'TRANSFER',
}

export enum VehicleType {
  MOTORCYCLE = 'MOTORCYCLE',
  CAR = 'CAR',
  PICKUP_SUV = 'PICKUP_SUV',
  VAN = 'VAN',
  TRUCK_BUS = 'TRUCK_BUS',
}

export type {
  CreateServiceInput,
  NearbyServicesQuery,
  UpdateServiceStatusInput,
  CreateQuoteInput,
  AcceptQuoteInput,
} from '../schemas/service.schema';
