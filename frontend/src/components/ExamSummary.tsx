import { ExamAttempt } from '../types';
import { formatPercentage } from '../utils/format';
import { Card } from './Card';

export function ExamSummary({ attempt }: { attempt: ExamAttempt }) {
  return (
    <Card className="overflow-hidden p-7 text-center">
      <div className={`text-sm font-bold uppercase tracking-[0.25em] ${attempt.passed ? 'text-brand-400' : 'text-red-400'}`}>{attempt.passed ? 'Passed' : 'Failed'}</div>
      <div className="mt-2 text-4xl font-black text-white sm:text-5xl">{attempt.score ?? 0} <span className="text-xl font-semibold text-slate-500">/ 1000</span></div>
      <p className="mt-2 text-sm text-slate-500">Practice scaled score — not Cisco's proprietary scoring algorithm.</p>
      <div className="mx-auto mt-7 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryStat label="Correct" value={attempt.correctAnswers ?? 0} />
        <SummaryStat label="Incorrect" value={attempt.missedAnswers ?? 0} />
        <SummaryStat label="Percentage" value={formatPercentage(attempt.percentage)} />
        <SummaryStat label="Questions" value={attempt.totalQuestions} />
      </div>
    </Card>
  );
}

function SummaryStat({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-xl border border-ink-600 bg-ink-900/50 p-4"><div className="text-xl font-bold text-white">{value}</div><div className="mt-1 text-xs text-slate-500">{label}</div></div>;
}
