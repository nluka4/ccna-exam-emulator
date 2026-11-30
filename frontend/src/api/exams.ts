import { apiClient } from './client';
import { AnswerSubmission, ExamAttempt, ExamHistoryItem } from '../types';

export const examsApi = {
  async start(params: {
    topicIds: string[];
    questionCount: number | 'ALL';
    randomizeQuestions: boolean;
    randomizeAnswers: boolean;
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
  async submitAnswer(examId: string, attemptQuestionId: string, submission: AnswerSubmission): Promise<ExamQuestionResponse> {
    const response = await apiClient.put(`/exams/${examId}/answers/${attemptQuestionId}`, submission);
    return response.data.data;
  },
  async finish(id: string): Promise<ExamAttempt> {
    const response = await apiClient.post(`/exams/${id}/finish`);
    return response.data.data;
  },
};

type ExamQuestionResponse = ExamAttempt['questions'][number];
