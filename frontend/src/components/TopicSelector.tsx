import { Topic } from '../types';

export function TopicSelector({ topics, selected, onToggle, onSelectAll, onClearAll }: {
  topics: Topic[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-semibold text-white">Topics</h2><p className="text-xs text-slate-500">{selected.size} of {topics.length} selected</p></div>
        <div className="flex gap-3 text-sm"><button type="button" onClick={onSelectAll} className="text-brand-400 hover:text-brand-300">Select All</button><button type="button" onClick={onClearAll} className="text-slate-400 hover:text-white">Clear All</button></div>
      </div>
      <div className="max-h-[420px] overflow-y-auto rounded-xl border border-ink-600 bg-ink-900/30">
        {topics.map((topic) => (
          <label key={topic.id} className="flex cursor-pointer items-center gap-3 border-b border-ink-700/70 px-4 py-3 last:border-b-0 hover:bg-ink-700/30">
            <input type="checkbox" checked={selected.has(topic.id)} onChange={() => onToggle(topic.id)} className="h-4 w-4 accent-brand-500" />
            <span className="w-16 shrink-0 text-xs font-semibold text-slate-500">Day {topic.dayNumber}</span>
            <span className="min-w-0 flex-1 text-sm text-slate-200">{topic.name}</span>
            <span className="rounded-md bg-ink-700 px-2 py-1 text-xs text-slate-400">{topic.questionCount}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
