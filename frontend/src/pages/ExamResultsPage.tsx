import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { examsApi } from '../api/exams';
import { DomainResult, ExamReviewQuestion } from '../types';
import { useAsync } from '../hooks/useAsync';
import { BackButton } from '../components/BackButton';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { ExamSummary } from '../components/ExamSummary';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { WrongAnswerCard } from '../components/WrongAnswerCard';

type ReviewFilter = 'MISSED' | 'UNANSWERED' | 'ALL';

export function ExamResultsPage({ backTo }: { backTo: string }) {
  const { examId } = useParams<{ examId: string }>();
  const { data: attempt, loading, error, refetch } = useAsync(() => examsApi.get(examId!), [examId]);
  const [filter, setFilter] = useState<ReviewFilter>('MISSED');
  const questions = useMemo(() => attempt?.status === 'COMPLETED' ? attempt.questions as ExamReviewQuestion[] : [], [attempt]);
  const missed = questions.filter((question) => !question.isCorrect);
  const unanswered = questions.filter((question) => !question.answered);

  if (loading) return <LoadingSpinner label="Loading exam results…" />;
  if (error) return <ErrorMessage message={error} onRetry={refetch} />;
  if (!attempt) return null;
  if (attempt.status !== 'COMPLETED') return <ErrorMessage message="This exam is still in progress. Finish it before opening results." />;

  const domainResults = (attempt as { domainResults?: DomainResult[] | null }).domainResults ?? null;
  const visible = filter === 'ALL' ? questions : filter === 'UNANSWERED' ? unanswered : missed;
  const tabs: Array<[ReviewFilter, string]> = [['MISSED', `Missed (${missed.length})`], ['UNANSWERED', `Unanswered (${unanswered.length})`], ['ALL', `All questions (${questions.length})`]];
  return (
    <div className="mx-auto max-w-5xl space-y-6"><BackButton to={backTo} /><ExamSummary attempt={attempt} />
      {domainResults && domainResults.length > 0 && <Card className="p-5 sm:p-6"><h2 className="text-lg font-semibold text-fg">Results by CCNA domain</h2><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead><tr className="border-b border-ink-600 text-left text-slate-400"><th className="px-3 py-2 font-medium">Domain</th><th className="px-3 py-2 font-medium">Correct</th><th className="px-3 py-2 font-medium">Answered</th><th className="px-3 py-2 font-medium w-1/3">Score</th></tr></thead>
        <tbody>{domainResults.map((domain) => <tr key={domain.domain} className="border-b border-ink-700/70"><td className="px-3 py-2 text-slate-200">{domain.label}</td><td className="px-3 py-2">{domain.correct} / {domain.total}{domain.earned !== undefined && domain.earned > domain.correct && <span className="ml-1.5 text-xs text-slate-500">({Number(domain.earned.toFixed(2))} points)</span>}</td><td className="px-3 py-2 text-slate-400">{domain.answered} / {domain.total}</td><td className="px-3 py-2"><div className="flex items-center gap-3"><div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-700"><div className={`h-full ${domain.percentage >= 82.5 ? 'bg-ok-500' : domain.percentage >= 60 ? 'bg-amber-400' : 'bg-red-500'}`} style={{ width: `${domain.percentage}%` }} /></div><span className="w-14 text-right tabular-nums text-slate-300">{domain.percentage}%</span></div></td></tr>)}</tbody></table></div></Card>}
      <section><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold text-fg">Review</h2><p className="mt-1 text-sm text-slate-500">Explanations, references and answer images come from the snapshot taken when the exam started, so later bank edits do not change this review.</p></div><div className="flex flex-wrap gap-2">{tabs.map(([value, label]) => <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${filter === value ? 'border-brand-400 bg-brand-500/15 text-brand-300' : 'border-ink-600 text-slate-400 hover:border-ink-500'}`}>{label}</button>)}</div></div>
        <div className="space-y-4">{visible.map((question) => <WrongAnswerCard key={question.attemptQuestionId} question={question} />)}{visible.length === 0 && <Card className="p-10 text-center"><div className="text-2xl">✓</div><p className="mt-2 font-semibold text-ok-300">{filter === 'UNANSWERED' ? 'Every question was answered.' : 'Perfect score: no missed questions.'}</p></Card>}</div></section></div>
  );
}
