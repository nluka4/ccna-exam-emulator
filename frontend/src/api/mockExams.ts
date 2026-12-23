import { apiClient } from './client';
import { AnswerSubmission, MockAvailability, MockState } from '../types';

export const mockExamsApi = {
  async availability(questionCount: number, labCount?: number): Promise<MockAvailability> {
    const response = await apiClient.get('/mock-exams/availability', { params: { questionCount, labCount } });
    return response.data.data;
  },
  async start(questionCount: number, labCount: number): Promise<MockState> {
    const response = await apiClient.post('/mock-exams', { questionCount, labCount });
    return response.data.data;
  },
  async active(): Promise<MockState | null> {
    const response = await apiClient.get('/mock-exams/active');
    return response.data.data;
  },
  async get(id: string): Promise<MockState> {
    const response = await apiClient.get(`/mock-exams/${id}`);
    return response.data.data;
  },
  async saveAnswer(id: string, position: number, answer: AnswerSubmission): Promise<MockState> {
    const response = await apiClient.put(`/mock-exams/${id}/questions/${position}/answer`, answer);
    return response.data.data;
  },
  async advance(id: string, fromPosition: number, answer?: AnswerSubmission): Promise<MockState> {
    const response = await apiClient.post(`/mock-exams/${id}/advance`, { fromPosition, ...(answer ? { answer } : {}) });
    return response.data.data;
  },
  async submit(id: string): Promise<MockState> {
    const response = await apiClient.post(`/mock-exams/${id}/submit`);
    return response.data.data;
  },
};
