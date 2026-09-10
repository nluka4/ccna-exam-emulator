import axios, { AxiosError } from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api';

export const apiClient = axios.create({ baseURL: API_BASE_URL, timeout: 20_000 });

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status?: number,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ error?: { code?: string; message?: string; details?: unknown } }>) => {
    const apiError = error.response?.data?.error;
    if (apiError?.message) {
      return Promise.reject(new ApiRequestError(apiError.message, apiError.code ?? 'API_ERROR', error.response?.status, apiError.details));
    }
    return Promise.reject(new ApiRequestError(error.message || 'Unable to reach the API', 'NETWORK_ERROR'));
  },
);
