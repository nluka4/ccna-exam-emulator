import { apiClient } from './client';
import { ExamAttempt, ExamHistoryItem } from '../types';

export const examsApi = {
<<<<<<< HEAD
  start: async (params: {
=======
  async start(params: {
>>>>>>> origin/main
    topicIds: string[];
    questionCount: number | 'ALL';
    randomizeQuestions: boolean;
    randomizeAnswers: boolean;
<<<<<<< HEAD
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
=======
  }): Promise<ExamAttempt> {
    const response = await apiClient.post('/exams', params);
    return response.data.data;
  },
  async get(id: string): Promise<ExamAttempt> {
    const response = await apiClient.get(`/exams/${id}`);
    return response.data.data;
  },
  async listHistory(): Promise<ExamHistoryItem[]> {
    const response = await apiClient.get('/exams');
    return response.data.data;
  },
  async getActive(): Promise<ExamAttempt | null> {
    const response = await apiClient.get('/exams/active');
    return response.data.data;
  },
  async submitAnswer(examId: string, attemptQuestionId: string, selectedOptionLabels: string[]): Promise<ExamQuestionResponse> {
    const response = await apiClient.put(`/exams/${examId}/answers/${attemptQuestionId}`, { selectedOptionLabels });
    return response.data.data;
  },
  async finish(id: string): Promise<ExamAttempt> {
    const response = await apiClient.post(`/exams/${id}/finish`);
    return response.data.data;
  },
};

type ExamQuestionResponse = ExamAttempt['questions'][number];
>>>>>>> origin/main
