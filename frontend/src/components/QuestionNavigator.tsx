export function QuestionNavigator({ totalQuestions, currentPosition, answeredPositions, onJump }: {
  totalQuestions: number;
  currentPosition: number;
  answeredPositions: Set<number>;
  onJump: (position: number) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {Array.from({ length: totalQuestions }, (_, index) => index + 1).map((position) => {
        const current = position === currentPosition;
        const answered = answeredPositions.has(position);
        return (
          <button key={position} type="button" onClick={() => onJump(position)} aria-current={current ? 'step' : undefined}
            className={`h-9 w-9 rounded-lg border text-xs font-semibold transition ${current ? 'border-brand-400 bg-brand-500 text-ink-950' : answered ? 'border-brand-500/40 bg-brand-500/10 text-brand-300' : 'border-ink-600 bg-ink-900/40 text-slate-400 hover:border-ink-500'}`}>
            {position}
          </button>
        );
      })}
    </div>
  );
}
