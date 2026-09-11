import { apiClient } from './client';
import { ImportSummary } from '../types';

export const importApi = {
  async uploadCsv(file: File): Promise<ImportSummary> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post('/import/questions', formData);
    return response.data.data;
  },
};
