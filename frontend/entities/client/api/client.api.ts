import { apiRequest } from '@/shared/api/http-client';
import type {
  ClientCredentials,
  CreateClientPayload,
  CreateClientResponse,
  ResetClientPasswordResponse,
  UpdateClientPayload,
  WorkerClient,
} from '../model/types';

type WorkerClientDto = {
  id: string;
  name: string;
  regularRate: string;
  weekendRate: string | null;
  specialDays?: { weekday: number; rate: string }[];
  phone: string | null;
  notes: string | null;
  isActive: boolean;
  login: string | null;
  isInitialPasswordChanged: boolean;
};

type CreateClientResponseDto = {
  client: WorkerClientDto;
  credentials: ClientCredentials;
};

export const clientApi = {
  getClients: async () => {
    const clients = await apiRequest<WorkerClientDto[]>('/clients');

    return clients.map(mapClient);
  },

  getCurrentClient: async () => {
    const client = await apiRequest<WorkerClientDto>('/clients/me');

    return mapClient(client);
  },

  createClient: async (payload: CreateClientPayload): Promise<CreateClientResponse> => {
    const response = await apiRequest<CreateClientResponseDto>('/clients', {
      method: 'POST',
      body: payload,
    });

    return {
      client: mapClient(response.client),
      credentials: response.credentials,
    };
  },

  updateLogin: async (clientId: string, login: string) => {
    const client = await apiRequest<WorkerClientDto>(`/clients/${clientId}/login`, {
      method: 'PATCH',
      body: { login },
    });

    return mapClient(client);
  },

  resetPassword: (clientId: string) =>
    apiRequest<ResetClientPasswordResponse>(`/clients/${clientId}/reset-password`, {
      method: 'POST',
    }),

  updateClient: async (clientId: string, payload: UpdateClientPayload) => {
    const client = await apiRequest<WorkerClientDto>(`/clients/${clientId}`, {
      method: 'PATCH',
      body: payload,
    });

    return mapClient(client);
  },
};

function mapClient(client: WorkerClientDto): WorkerClient {
  return {
    ...client,
    regularRate: Number(client.regularRate),
    weekendRate: client.weekendRate === null ? null : Number(client.weekendRate),
    specialDays: (client.specialDays ?? []).map((specialDay) => ({
      weekday: specialDay.weekday,
      rate: Number(specialDay.rate),
    })),
  };
}
