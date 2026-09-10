import { apiClient } from './client';
import { ImportSummary } from '../types';

export const importApi = {
  uploadCsv: async (file: File): Promise<ImportSummary> => {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await apiClient.post('/import/questions', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data;
  },
};
