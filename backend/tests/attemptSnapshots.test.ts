import { describe, expect, it } from 'vitest';
import { canShuffleOptions } from '../src/services/exam/attemptSnapshots';

describe('option shuffling', () => {
  it('shuffles independent options', () => {
    expect(canShuffleOptions([{ text: 'OSPF' }, { text: 'EIGRP' }, { text: 'RIP' }])).toBe(true);
  });

  it('keeps the order when options refer to other options or positions', () => {
    expect(canShuffleOptions([{ text: 'OSPF' }, { text: 'All of the above' }])).toBe(false);
    expect(canShuffleOptions([{ text: 'OSPF' }, { text: 'Both A and C' }])).toBe(false);
    expect(canShuffleOptions([{ text: 'None of these' }, { text: 'RIP' }])).toBe(false);
    expect(canShuffleOptions([{ text: 'Option B is wrong' }, { text: 'RIP' }])).toBe(false);
  });
});
