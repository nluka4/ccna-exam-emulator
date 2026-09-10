import axios, { AxiosError } from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

export class ApiRequestError extends Error {
  code: string;
  details?: unknown;
  status?: number;

  constructor(message: string, code: string, status?: number, details?: unknown) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ error?: { code: string; message: string; details?: unknown } }>) => {
    const payload = error.response?.data?.error;
    if (payload) {
      throw new ApiRequestError(payload.message, payload.code, error.response?.status, payload.details);
    }
    throw new ApiRequestError(error.message || 'Network error — is the backend running?', 'NETWORK_ERROR');
  }
);