import { UserRole } from './user';

export interface AuthUser {
  id: string;
  phone: string;
  role: UserRole;
}

export interface AuthSessionMeta {
  id: string;
  token: string;
  userId: string;
  expiresAt: string | Date;
}

export interface AuthSession {
  user: AuthUser;
  session: AuthSessionMeta;
}

export interface SendOtpRequest {
  phoneNumber: string;
}

export interface VerifyOtpRequest {
  phoneNumber: string;
  code: string;
}

export type AuthSessionResponse = AuthSession | null;
