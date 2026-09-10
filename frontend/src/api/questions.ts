import { apiClient } from './client';
import { Question, QuestionType } from '../types';

<<<<<<< HEAD
export const questionsApi = {
  list: async (params: { search?: string; topicId?: string; questionType?: QuestionType }): Promise<Question[]> => {
    const { data } = await apiClient.get('/questions', { params });
    return data.data;
=======
export interface QuestionFilters {
  search?: string;
  topicId?: string;
  questionType?: QuestionType;
  dayMin?: number;
  dayMax?: number;
}

export const questionsApi = {
  async list(filters: QuestionFilters = {}): Promise<Question[]> {
    const response = await apiClient.get('/questions', { params: filters });
    return response.data.data;
  },
  async getById(id: string): Promise<Question> {
    const response = await apiClient.get(`/questions/${id}`);
    return response.data.data;
>>>>>>> origin/main
  },
};
