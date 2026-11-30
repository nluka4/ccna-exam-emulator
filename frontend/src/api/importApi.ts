import { apiClient } from './client';
import { ArchiveCommitResult, ArchivePreview, ImportSummary } from '../types';

export const importApi = {
  async uploadCsv(file: File): Promise<ImportSummary> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post('/import/questions', formData);
    return response.data.data;
  },
  /** Uploads and validates a converted-exam ZIP. Nothing is written to the bank yet. */
  async previewArchive(file: File, onProgress?: (fraction: number) => void): Promise<ArchivePreview> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post('/import/archive', formData, {
      timeout: 0,
      onUploadProgress: (event) => {
        if (onProgress && event.total) onProgress(event.loaded / event.total);
      },
    });
    return response.data.data;
  },
  async commitArchive(token: string): Promise<ArchiveCommitResult> {
    const response = await apiClient.post(`/import/archive/${token}/commit`, undefined, { timeout: 0 });
    return response.data.data;
  },
  async discardArchive(token: string): Promise<void> {
    await apiClient.delete(`/import/archive/${token}`);
  },
};
