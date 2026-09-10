import { apiClient } from './client';
<<<<<<< HEAD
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
=======
import { HistoryPoint, StatisticsOverview } from '../types';

export const statisticsApi = {
  async overview(): Promise<StatisticsOverview> {
    const response = await apiClient.get('/statistics/overview');
    return response.data.data;
  },
  async history(): Promise<HistoryPoint[]> {
    const response = await apiClient.get('/statistics/history');
    return response.data.data;
>>>>>>> origin/main
  },
};
