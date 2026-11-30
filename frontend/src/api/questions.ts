import { apiClient } from './client';
import { CcnaDomain, Question, QuestionSummary, QuestionType } from '../types';

export interface QuestionFilters {
  search?: string;
  topicId?: string;
  questionType?: QuestionType;
  dayMin?: number;
  dayMax?: number;
  domain?: CcnaDomain | 'UNASSIGNED';
  sourceExam?: string;
  origin?: 'IMPORTED' | 'COURSE';
  hasReviewFlags?: boolean;
  mockEligible?: boolean;
  ineligibleReason?: string;
}

export interface QuestionUpdate {
  domain?: CcnaDomain | null;
  questionType?: QuestionType;
  questionText?: string;
  codeBlock?: string | null;
  explanation?: string;
  referencesText?: string | null;
  rawOptions?: string;
  rawCorrectAnswer?: string;
  exhibitRequired?: boolean;
  reviewResolved?: boolean;
  topicDay?: number | null;
}

export interface TopicAssignmentResult {
  examined: number;
  assigned: number;
  unmatched: number;
  domainsFilled: number;
}

export const questionsApi = {
  async list(filters: QuestionFilters = {}): Promise<Question[]> {
    const response = await apiClient.get('/questions', { params: filters });
    return response.data.data;
  },
  async getById(id: string): Promise<Question> {
    const response = await apiClient.get(`/questions/${id}`);
    return response.data.data;
  },
  async summary(): Promise<QuestionSummary> {
    const response = await apiClient.get('/questions/summary');
    return response.data.data;
  },
  /** Sorts imported questions without a course day into one. */
  async assignTopics(): Promise<TopicAssignmentResult> {
    const response = await apiClient.post('/questions/assign-topics');
    return response.data.data;
  },
  async update(id: string, patch: QuestionUpdate): Promise<Question> {
    const response = await apiClient.patch(`/questions/${id}`, patch);
    return response.data.data;
  },
};

export const exhibitApi = {
  async upload(id: string, file: File): Promise<Question> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post(`/questions/${id}/exhibit`, formData);
    return response.data.data;
  },
  async approveOriginal(id: string): Promise<Question> {
    const response = await apiClient.post(`/questions/${id}/exhibit`, { useQuestionImage: true });
    return response.data.data;
  },
  async revoke(id: string): Promise<Question> {
    const response = await apiClient.delete(`/questions/${id}/exhibit`);
    return response.data.data;
  },
};
