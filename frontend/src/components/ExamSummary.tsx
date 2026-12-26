import { ExamAttempt } from '../types';
import { formatPercentage } from '../utils/format';
import { Card } from './Card';

export function ExamSummary({ attempt }: { attempt: ExamAttempt & { autoSubmitted?: boolean } }) {
  const mock = attempt.mode === 'MOCK';
  const labs = (attempt.labCount ?? 0) > 0;
  return (
    <Card className="overflow-hidden p-7 text-center">
      <div className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">{mock ? 'CCNA Mock Exam · practice score' : 'Practice exam'}</div>
      <div className={`mt-2 text-sm font-semibold uppercase tracking-[0.25em] ${attempt.passed ? 'text-ok-400' : 'text-red-400'}`}>{attempt.passed ? 'Passed' : 'Failed'}</div>
      <div className="mt-2 text-4xl font-medium tracking-display text-fg sm:text-5xl">{attempt.score ?? 0} <span className="text-xl font-semibold text-slate-500">/ 1000</span></div>
      <p className="mt-2 text-sm text-slate-500">Practice scaled score (percentage × 10), not Cisco's proprietary scoring algorithm.</p>
      {attempt.autoSubmitted && <p className="mt-2 text-sm font-semibold text-amber-300">Time ran out. The exam was submitted automatically at the deadline.</p>}
      <div className="mx-auto mt-7 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryStat label={labs ? 'Fully correct items' : 'Correct (raw score)'} value={`${attempt.correctAnswers ?? 0} / ${attempt.totalQuestions}`} />
        {labs ? <SummaryStat label="Points with partial lab credit" value={`${Number((attempt.earnedPoints ?? 0).toFixed(2))} / ${attempt.totalQuestions}`} /> : <SummaryStat label="Incorrect or unanswered" value={attempt.missedAnswers ?? 0} />}
        <SummaryStat label="Percentage" value={formatPercentage(attempt.percentage)} />
        <SummaryStat label="Answered" value={`${attempt.answeredCount ?? 0} / ${attempt.totalQuestions}`} />
      </div>
    </Card>
  );
}

function SummaryStat({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-xl border border-ink-600 bg-ink-900/50 p-4"><div className="text-xl font-semibold text-fg">{value}</div><div className="mt-1 text-xs text-slate-500">{label}</div></div>;
}
