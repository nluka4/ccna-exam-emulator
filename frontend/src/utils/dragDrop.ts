import { DragDropDefinition, DragDropPair } from '../types';

/**
 * TARGET mode: each target holds at most one item; the same item may fill several targets.
 * Passing itemId = null clears the target.
 */
export function assignToTarget(pairs: DragDropPair[], targetId: string, itemId: string | null): DragDropPair[] {
  const rest = pairs.filter((pair) => pair.targetId !== targetId);
  return itemId ? [...rest, { targetId, itemId }] : rest;
}

/**
 * CATEGORY mode: each item is placed in at most one category; a category holds many items.
 * Passing targetId = null takes the item back out.
 */
export function placeItem(pairs: DragDropPair[], itemId: string, targetId: string | null): DragDropPair[] {
  const rest = pairs.filter((pair) => pair.itemId !== itemId);
  return targetId ? [...rest, { targetId, itemId }] : rest;
}

/** Applies a drop from the UI according to the question's mode. */
export function applyDrop(definition: Pick<DragDropDefinition, 'mode'>, pairs: DragDropPair[], itemId: string, targetId: string | null): DragDropPair[] {
  if (definition.mode === 'CATEGORY') return placeItem(pairs, itemId, targetId);
  return targetId ? assignToTarget(pairs, targetId, itemId) : pairs.filter((pair) => pair.itemId !== itemId);
}

export function itemsInTarget(pairs: DragDropPair[], targetId: string): string[] {
  return pairs.filter((pair) => pair.targetId === targetId).map((pair) => pair.itemId);
}

export function sameMapping(a: DragDropPair[], b: DragDropPair[]): boolean {
  const encode = (pairs: DragDropPair[]) => pairs.map((pair) => `${pair.targetId}>${pair.itemId}`).sort().join('|');
  return encode(a) === encode(b);
}
