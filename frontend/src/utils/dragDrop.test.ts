import { describe, expect, it } from 'vitest';
import { applyDrop, assignToTarget, itemsInTarget, placeItem, sameMapping } from './dragDrop';

describe('drag-and-drop response helpers', () => {
  it('TARGET mode keeps one item per target and allows reusing an item', () => {
    let pairs = assignToTarget([], 't1', 'i1');
    pairs = assignToTarget(pairs, 't2', 'i1');
    pairs = assignToTarget(pairs, 't1', 'i2');
    expect(itemsInTarget(pairs, 't1')).toEqual(['i2']);
    expect(itemsInTarget(pairs, 't2')).toEqual(['i1']);
    expect(assignToTarget(pairs, 't1', null)).toEqual([{ targetId: 't2', itemId: 'i1' }]);
  });

  it('CATEGORY mode places each item once and groups several items per category', () => {
    let pairs = placeItem([], 'i1', 't1');
    pairs = placeItem(pairs, 'i2', 't1');
    pairs = placeItem(pairs, 'i1', 't2');
    expect(itemsInTarget(pairs, 't1')).toEqual(['i2']);
    expect(itemsInTarget(pairs, 't2')).toEqual(['i1']);
    expect(placeItem(pairs, 'i2', null)).toEqual([{ targetId: 't2', itemId: 'i1' }]);
  });

  it('applies drops according to the mode', () => {
    expect(applyDrop({ mode: 'TARGET' }, [{ targetId: 't1', itemId: 'i1' }], 'i2', 't1')).toEqual([{ targetId: 't1', itemId: 'i2' }]);
    expect(applyDrop({ mode: 'CATEGORY' }, [{ targetId: 't1', itemId: 'i1' }], 'i2', 't1')).toHaveLength(2);
    expect(applyDrop({ mode: 'TARGET' }, [{ targetId: 't1', itemId: 'i1' }, { targetId: 't2', itemId: 'i1' }], 'i1', null)).toEqual([]);
  });

  it('compares mappings independent of order', () => {
    expect(sameMapping([{ targetId: 't1', itemId: 'i1' }, { targetId: 't2', itemId: 'i2' }], [{ targetId: 't2', itemId: 'i2' }, { targetId: 't1', itemId: 'i1' }])).toBe(true);
    expect(sameMapping([{ targetId: 't1', itemId: 'i1' }], [])).toBe(false);
  });
});
