import { apiClient } from './client';
import { ExamAttempt, ExamHistoryItem } from '../types';

export const examsApi = {
  start: async (params: {
    topicIds: string[];
    questionCount: number | 'ALL';
    randomizeQuestions: boolean;
    randomizeAnswers: boolean;
  }): Promise<ExamAttempt> => {
    const { data } = await apiClient.post('/exams', params);
    return data.data;
  },
  get: async (id: string): Promise<ExamAttempt> => {
    const { data } = await apiClient.get(`/exams/${id}`);
    return data.data;
  },
  listHistory: async (): Promise<ExamHistoryItem[]> => {
    const { data } = await apiClient.get('/exams');
    return data.data;
  },
  submitAnswer: async (examId: string, attemptQuestionId: string, selectedOptionLabels: string[]) => {
    const { data } = await apiClient.put(`/exams/${examId}/answers/${attemptQuestionId}`, { selectedOptionLabels });
    return data.data;
  },
  finish: async (id: string): Promise<ExamAttempt> => {
    const { data } = await apiClient.post(`/exams/${id}/finish`);
    return data.data;
  },
};
