import { apiClient } from './client';
import { HistoryPoint, StatisticsOverview } from '../types';

export const statisticsApi = {
  async overview(): Promise<StatisticsOverview> {
    const response = await apiClient.get('/statistics/overview');
    return response.data.data;
  },
  async history(): Promise<HistoryPoint[]> {
    const response = await apiClient.get('/statistics/history');
    return response.data.data;
  },
};
