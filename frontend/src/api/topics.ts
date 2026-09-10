import { apiClient } from './client';
import { Topic, Question } from '../types';

export const topicsApi = {
  list: async (): Promise<Topic[]> => {
    const { data } = await apiClient.get('/topics');
    return data.data;
  },
  getById: async (id: string): Promise<Topic> => {
    const { data } = await apiClient.get(`/topics/${id}`);
    return data.data;
  },
  getQuestions: async (id: string): Promise<Question[]> => {
    const { data } = await apiClient.get(`/topics/${id}/questions`);
    return data.data;
  },
};
