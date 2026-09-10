<<<<<<< HEAD
interface Props {
=======
export function QuestionNavigator({ totalQuestions, currentPosition, answeredPositions, onJump }: {
>>>>>>> origin/main
  totalQuestions: number;
  currentPosition: number;
  answeredPositions: Set<number>;
  onJump: (position: number) => void;
<<<<<<< HEAD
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
=======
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
>>>>>>> origin/main
          </button>
        );
      })}
    </div>
  );
<<<<<<< HEAD
}
=======
}
>>>>>>> origin/main
