import { apiClient } from './client';
import { CommandResult, LabCatalogItem, LabGrade, LabHistoryItem, LabSession } from '../labs/types';

const session = (id: string) => `/labs/sessions/${id}`;

export const labsApi = {
  async catalog(): Promise<LabCatalogItem[]> { return (await apiClient.get('/labs')).data.data; },
  async history(labId: string): Promise<LabHistoryItem[]> { return (await apiClient.get(`/labs/${labId}/history`)).data.data; },
  async start(labId: string, options: { fresh?: boolean; timeLimitMinutes?: number } = {}): Promise<LabSession> { return (await apiClient.post(`/labs/${labId}/sessions`, options)).data.data; },
  async get(id: string): Promise<LabSession> { return (await apiClient.get(session(id))).data.data; },
  async run(id: string, body: { requestId: string; revision: number; device: string; lines: string[] }): Promise<CommandResult> { return (await apiClient.post(`${session(id)}/commands`, body)).data.data; },
  async help(id: string, device: string, line: string): Promise<string> { return (await apiClient.post(`${session(id)}/assist`, { device, line, kind: 'help' })).data.data.text; },
  async complete(id: string, device: string, line: string): Promise<string> { return (await apiClient.post(`${session(id)}/assist`, { device, line, kind: 'complete' })).data.data.line; },
  async check(id: string): Promise<LabGrade> { return (await apiClient.post(`${session(id)}/check`)).data.data; },
  async hint(id: string, task: string): Promise<{ task: string; hints: string[] }> { return (await apiClient.post(`${session(id)}/hint`, { task })).data.data; },
  async reset(id: string): Promise<LabSession> { return (await apiClient.post(`${session(id)}/reset`)).data.data; },
  async submit(id: string): Promise<LabSession> { return (await apiClient.post(`${session(id)}/submit`)).data.data; },
};
