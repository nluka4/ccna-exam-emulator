import { apiClient } from './client';
import { Question, Topic } from '../types';

export const topicsApi = {
  async list(): Promise<Topic[]> {
    const response = await apiClient.get('/topics');
    return response.data.data;
  },
  async getById(id: string): Promise<Topic> {
    const response = await apiClient.get(`/topics/${id}`);
    return response.data.data;
  },
  async getQuestions(id: string): Promise<Question[]> {
    const response = await apiClient.get(`/topics/${id}/questions`);
    return response.data.data;
  },
};
