/** A row of mutually exclusive filters, joined like one control. */
export function FilterTabs<T extends string>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<readonly [T, string]>; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-ink-600 bg-ink-900 p-1">
      {options.map(([key, text]) => <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={`min-h-[36px] rounded-md px-3.5 text-sm font-medium transition ${value === key ? 'bg-brand-500 text-onbrand' : 'text-slate-400 hover:bg-ink-700 hover:text-fg'}`}>{text}</button>)}
    </div>
  );
}
