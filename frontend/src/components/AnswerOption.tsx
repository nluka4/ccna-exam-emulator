export function AnswerOption({ label, text, selected, multi, onToggle, disabled = false }: {
  label: string;
  text: string;
  selected: boolean;
  multi: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition ${selected ? 'border-brand-500 bg-brand-500/10' : 'border-ink-600 bg-ink-900/30 hover:border-ink-500 hover:bg-ink-700/40'} ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}>
      <input type={multi ? 'checkbox' : 'radio'} checked={selected} onChange={onToggle} disabled={disabled} className="mt-1 h-4 w-4 accent-brand-500" />
      {/* Choices made of several commands keep one command per line, as in the source. */}
      <span className="flex gap-2 text-sm leading-6 text-slate-200"><strong className="text-white">{label}.</strong><span className="whitespace-pre-line break-words">{text}</span></span>
    </label>
  );
}
