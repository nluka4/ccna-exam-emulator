import { DragEvent, useState } from 'react';
import { DragDropDefinition, DragDropPair } from '../types';
import { applyDrop, assignToTarget, itemsInTarget, placeItem } from '../utils/dragDrop';

const selectClass = 'w-full rounded-lg border border-ink-600 bg-ink-900 px-2 py-1.5 text-sm text-slate-200 disabled:opacity-60';

/**
 * Drag items onto targets, or use the dropdowns (keyboard friendly).
 * TARGET mode: one item per target, items reusable. CATEGORY mode: items sorted into groups.
 */
export function DragDropInput({ definition, value, onChange, disabled = false }: {
  definition: DragDropDefinition;
  value: DragDropPair[];
  onChange: (pairs: DragDropPair[]) => void;
  disabled?: boolean;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const itemText = (id: string) => definition.items.find((item) => item.id === id)?.text ?? id;
  const placed = new Set(value.map((pair) => pair.itemId));
  const palette = definition.mode === 'CATEGORY' ? definition.items.filter((item) => !placed.has(item.id)) : definition.items;

  function onDragStart(event: DragEvent, itemId: string) {
    event.dataTransfer.setData('text/plain', itemId);
    event.dataTransfer.effectAllowed = 'move';
    setDragging(itemId);
  }
  function onDrop(event: DragEvent, targetId: string | null) {
    event.preventDefault();
    const itemId = event.dataTransfer.getData('text/plain') || dragging;
    setDragging(null); setHover(null);
    if (!itemId || disabled) return;
    onChange(applyDrop(definition, value, itemId, targetId));
  }
  // Cancelling both dragenter and dragover marks the zone as a valid drop target
  // (some browsers/input methods fire dragenter and drop without an intermediate dragover).
  const accept = (zone: string) => (event: DragEvent) => { if (!disabled) { event.preventDefault(); setHover(zone); } };
  const dropProps = (zone: string, targetId: string | null) => ({
    onDragEnter: accept(zone),
    onDragOver: accept(zone),
    onDragLeave: () => setHover((current) => (current === zone ? null : current)),
    onDrop: (event: DragEvent) => onDrop(event, targetId),
  });
  const chip = (itemId: string, key: string) => (
    <span key={key} draggable={!disabled} onDragStart={(event) => onDragStart(event, itemId)} onDragEnd={() => setDragging(null)}
      className={`inline-flex cursor-grab items-center rounded-lg border border-brand-600/60 bg-brand-600/20 px-3 py-1.5 text-sm text-brand-100 active:cursor-grabbing ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}>{itemText(itemId)}</span>
  );

  return (
    <div className="space-y-4">
      <div {...dropProps('palette', null)} className={`rounded-xl border border-dashed p-3 ${hover === 'palette' ? 'border-brand-400 bg-brand-500/5' : 'border-ink-600'}`}>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{definition.mode === 'CATEGORY' ? 'Items to place (drag back here to remove)' : 'Items (can be used more than once; drag here to clear a target)'}</p>
        <div className="flex flex-wrap gap-2">{palette.map((item) => chip(item.id, `palette-${item.id}`))}{palette.length === 0 && <span className="text-xs text-slate-500">All items placed.</span>}</div>
      </div>

      {definition.mode === 'TARGET' ? (
        <div className="space-y-2">{definition.targets.map((target) => {
          const current = itemsInTarget(value, target.id)[0] ?? '';
          return (
            <div key={target.id} className="grid items-center gap-2 rounded-xl border border-ink-600 bg-ink-900/30 p-3 lg:grid-cols-[1fr_minmax(14rem,20rem)_10rem]">
              <span className="text-sm text-slate-200">{target.text}</span>
              {/* A plain box as drop zone: native <select> elements can swallow drop events. */}
              <div {...dropProps(target.id, target.id)} className={`flex min-h-[2.75rem] items-center justify-between gap-2 rounded-lg border border-dashed p-1.5 ${hover === target.id ? 'border-brand-400 bg-brand-500/10' : 'border-ink-500 bg-amber-100/5'}`}>
                {current
                  ? <>{chip(current, `${target.id}-${current}`)}<button type="button" disabled={disabled} onClick={() => onChange(assignToTarget(value, target.id, null))} className="px-2 text-xs text-slate-400 hover:text-white" aria-label={`Clear ${target.text}`}>✕</button></>
                  : <span className="px-2 text-xs text-slate-500">Drop an item here</span>}
              </div>
              <select aria-label={`Item for ${target.text}`} value={current} disabled={disabled} onChange={(event) => onChange(assignToTarget(value, target.id, event.target.value || null))} className={selectClass}><option value="">Choose…</option>{definition.items.map((item) => <option key={item.id} value={item.id}>{item.text}</option>)}</select>
            </div>
          );
        })}</div>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{definition.targets.map((target) => (
            <div key={target.id} {...dropProps(target.id, target.id)} className={`min-h-[6rem] rounded-xl border p-3 ${hover === target.id ? 'border-brand-400 bg-brand-500/10' : 'border-ink-600 bg-ink-900/30'}`}>
              <p className="mb-2 text-sm font-semibold text-slate-200">{target.text}</p>
              <div className="flex flex-wrap gap-2">{itemsInTarget(value, target.id).map((itemId) => chip(itemId, `${target.id}-${itemId}`))}</div>
            </div>
          ))}</div>
          <details className="rounded-xl border border-ink-700 p-3 text-sm"><summary className="cursor-pointer text-xs font-semibold text-slate-400">Place items with dropdowns instead</summary><div className="mt-3 space-y-2">{definition.items.map((item) => {
            const current = value.find((pair) => pair.itemId === item.id)?.targetId ?? '';
            return <label key={item.id} className="grid items-center gap-2 sm:grid-cols-[1fr_14rem]"><span className="text-slate-300">{item.text}</span><select aria-label={`Category for ${item.text}`} value={current} disabled={disabled} onChange={(event) => onChange(placeItem(value, item.id, event.target.value || null))} className={selectClass}><option value="">Not placed</option>{definition.targets.map((target) => <option key={target.id} value={target.id}>{target.text}</option>)}</select></label>;
          })}</div></details>
        </>
      )}
    </div>
  );
}

/** Read-only comparison of the submitted mapping with the answer key (completed review). */
export function DragDropReview({ definition, response, correct }: { definition: DragDropDefinition; response: DragDropPair[]; correct: DragDropPair[] }) {
  const itemText = (id: string) => definition.items.find((item) => item.id === id)?.text ?? id;
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-sm"><thead><tr className="border-b border-ink-600 text-left text-xs text-slate-400"><th className="px-2 py-2 font-medium">{definition.mode === 'CATEGORY' ? 'Category' : 'Target'}</th><th className="px-2 py-2 font-medium">Your answer</th><th className="px-2 py-2 font-medium">Correct answer</th></tr></thead>
      <tbody>{definition.targets.map((target) => {
        const mine = itemsInTarget(response, target.id).map(itemText).sort();
        const right = itemsInTarget(correct, target.id).map(itemText).sort();
        const ok = mine.join('|') === right.join('|');
        return <tr key={target.id} className="border-b border-ink-700/70 align-top"><td className="px-2 py-2 text-slate-300">{target.text}</td><td className={`px-2 py-2 ${ok ? 'text-brand-300' : 'text-red-300'}`}>{mine.length ? mine.join(', ') : '—'}</td><td className="px-2 py-2 text-brand-300">{right.length ? right.join(', ') : '(leave empty)'}</td></tr>;
      })}</tbody></table></div>
  );
}
