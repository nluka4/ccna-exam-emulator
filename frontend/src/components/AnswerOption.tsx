interface Props {
  label: string;
  text: string;
  selected: boolean;
  multi: boolean;
  onToggle: () => void;
  disabled?: boolean;
}

export function AnswerOption({ label, text, selected, multi, onToggle, disabled }: Props) {
  return (
    <label
      className={`flex items-start gap-3 px-4 py-3 rounded-lg border cursor-pointer transition-colors ${
        selected ? 'border-brand-500 bg-brand-500/10' : 'border-ink-600 hover:bg-ink-700/40'
      } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
    >
      <input
        type={multi ? 'checkbox' : 'radio'}
        checked={selected}
        onChange={onToggle}
        disabled={disabled}
        className="mt-1 h-4 w-4 accent-brand-500 shrink-0"
      />
      <span className="text-slate-200 text-sm">
        <span className="font-semibold mr-2">{label}.</span>
        {text}
      </span>
    </label>
  );
}