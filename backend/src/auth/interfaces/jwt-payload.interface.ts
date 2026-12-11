import { UserRole } from '../../database/constants/hms.constants';

export interface JwtPayload {
  sub: string; // userId (PostgreSQL users.id)
  email: string;
  role: UserRole;
  hospitalId?: string;
  patientId?: string;
  patientCode?: string;
  doctorId?: string;
  doctorCode?: string;
  iat?: number;
  exp?: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface SafeUser {
  id: string;
  customId?: string;
  name: string;
  email: string;
  role: UserRole;
  hospitalId?: string;
  doctorId?: string;
  patientId?: string;
  doctorCode?: string;
  patientCode?: string;
  department?: string;
  phone?: string;
  avatar?: string;
  status: string;
  isLocked: boolean;
  isActive: boolean;
  lastActivity?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthResponseData {
  user: SafeUser;
  tokens: AuthTokens;
}
