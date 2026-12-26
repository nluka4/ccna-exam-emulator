import { describe, expect, it } from 'vitest';
import { byExamFilter, examFilterFrom } from './examFilter';

describe('exam filter', () => {
  it('reads the filter from the page address', () => {
    expect([examFilterFrom('mock'), examFilterFrom('practice'), examFilterFrom(null), examFilterFrom('other')]).toEqual(['MOCK', 'PRACTICE', 'ALL', 'ALL']);
  });

  it('separates mock and practice exams', () => {
    const items = [{ id: 1, mode: 'MOCK' as const }, { id: 2, mode: 'PRACTICE' as const }];
    expect(byExamFilter(items, 'ALL')).toHaveLength(2);
    expect(byExamFilter(items, 'MOCK')).toEqual([items[0]]);
    expect(byExamFilter(items, 'PRACTICE')).toEqual([items[1]]);
  });
});
