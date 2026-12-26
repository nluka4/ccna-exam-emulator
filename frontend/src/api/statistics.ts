import { apiClient } from './client';
import { ExamMode, HistoryPoint, StatisticsOverview } from '../types';

/** Without a mode, mock exams and practice exams are counted together. */
export const statisticsApi = {
  async overview(mode?: ExamMode): Promise<StatisticsOverview> {
    const response = await apiClient.get('/statistics/overview', { params: { mode } });
    return response.data.data;
  },
  async history(mode?: ExamMode): Promise<HistoryPoint[]> {
    const response = await apiClient.get('/statistics/history', { params: { mode } });
    return response.data.data;
  },
};
