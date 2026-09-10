import { apiClient } from './client';
<<<<<<< HEAD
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
=======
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
>>>>>>> origin/main
  },
};
