import { apiClient } from './client';
import { Question, QuestionType } from '../types';

export const questionsApi = {
  list: async (params: { search?: string; topicId?: string; questionType?: QuestionType }): Promise<Question[]> => {
    const { data } = await apiClient.get('/questions', { params });
    return data.data;
  },
};
