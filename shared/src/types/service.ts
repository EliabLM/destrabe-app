export enum ServiceStatus {
  PENDING = 'PENDING',
  QUOTED = 'QUOTED',
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum ServiceType {
  BREAKDOWN = 'BREAKDOWN',
  TRANSFER = 'TRANSFER',
}

export type {
  CreateServiceInput,
  NearbyServicesQuery,
  UpdateServiceStatusInput,
  CreateQuoteInput,
  AcceptQuoteInput,
} from '../schemas/service.schema';
