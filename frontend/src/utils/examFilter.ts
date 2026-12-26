import { ExamMode } from '../types';

export type ExamFilter = 'ALL' | ExamMode;
export const EXAM_FILTERS = [['ALL', 'All'], ['MOCK', 'Mock exams'], ['PRACTICE', 'Practice']] as const;

/** Reads the filter from a page address, so a filtered page can be reloaded or bookmarked. */
export function examFilterFrom(value: string | null): ExamFilter {
  return value === 'mock' ? 'MOCK' : value === 'practice' ? 'PRACTICE' : 'ALL';
}

export function byExamFilter<T extends { mode: ExamMode }>(items: T[], filter: ExamFilter): T[] {
  return filter === 'ALL' ? items : items.filter((item) => item.mode === filter);
}
