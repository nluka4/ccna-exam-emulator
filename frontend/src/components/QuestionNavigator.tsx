interface Props {
  totalQuestions: number;
  currentPosition: number;
  answeredPositions: Set<number>;
  onJump: (position: number) => void;
}

export function QuestionNavigator({ totalQuestions, currentPosition, answeredPositions, onJump }: Props) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {Array.from({ length: totalQuestions }, (_, i) => i + 1).map((pos) => {
        const isCurrent = pos === currentPosition;
        const isAnswered = answeredPositions.has(pos);
        return (
          <button
            key={pos}
            onClick={() => onJump(pos)}
            className={`h-8 w-8 rounded-md text-xs font-medium transition-colors ${
              isCurrent
                ? 'bg-brand-500 text-ink-900'
                : isAnswered
                ? 'bg-brand-500/20 text-brand-300 border border-brand-500/40'
                : 'bg-ink-700 text-slate-400 border border-ink-600 hover:bg-ink-600'
            }`}
          >
            {pos}
          </button>
        );
      })}
    </div>
  );
}