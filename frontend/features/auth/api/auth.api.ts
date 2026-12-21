import { apiRequest } from '@/shared/api/http-client';
import type {
  AuthResponse,
  ChangePasswordRequest,
  LoginRequest,
  MeResponse,
  RegisterWorkerRequest,
} from './auth.types';

export const authApi = {
  login: (data: LoginRequest) =>
    apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      auth: false,
      body: data,
    }),
  registerWorker: (data: RegisterWorkerRequest) =>
    apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      auth: false,
      body: data,
    }),
  me: () =>
    apiRequest<MeResponse>('/auth/me', {
      method: 'GET',
    }),
  changePassword: (data: ChangePasswordRequest) =>
    apiRequest<MeResponse>('/auth/change-password', {
      method: 'POST',
      body: data,
    }),
};
