import { apiClient } from './client';
import { StatisticsOverview } from '../types';

export interface HistoryPoint {
  id: string;
  date: string;
  totalQuestions: number;
  correctAnswers: number;
  missedAnswers: number;
  percentage: number | null;
  score: number | null;
  passed: boolean | null;
}

export const statisticsApi = {
  overview: async (): Promise<StatisticsOverview> => {
    const { data } = await apiClient.get('/statistics/overview');
    return data.data;
  },
  history: async (): Promise<HistoryPoint[]> => {
    const { data } = await apiClient.get('/statistics/history');
    return data.data;
  },
};
