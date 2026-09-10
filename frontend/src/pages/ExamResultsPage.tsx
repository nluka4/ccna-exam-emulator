import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { examsApi } from '../api/exams';
import { ExamReviewQuestion } from '../types';
import { useAsync } from '../hooks/useAsync';
import { BackButton } from '../components/BackButton';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { ExamSummary } from '../components/ExamSummary';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { WrongAnswerCard } from '../components/WrongAnswerCard';

export function ExamResultsPage({ backTo }: { backTo: string }) {
  const { examId } = useParams<{ examId: string }>();
  const { data: attempt, loading, error, refetch } = useAsync(() => examsApi.get(examId!), [examId]);
  const [reviewAll, setReviewAll] = useState(false);
  const questions = useMemo(() => attempt?.status === 'COMPLETED' ? attempt.questions as ExamReviewQuestion[] : [], [attempt]);
  const wrong = questions.filter((question) => !question.isCorrect);

  if (loading) return <LoadingSpinner label="Loading exam results…" />;
  if (error) return <ErrorMessage message={error} onRetry={refetch} />;
  if (!attempt) return null;
  if (attempt.status !== 'COMPLETED') return <ErrorMessage message="This exam is still in progress. Finish it before opening results." />;

  const visible = reviewAll ? questions : wrong;
  return (
    <div className="mx-auto max-w-5xl space-y-6"><BackButton to={backTo} /><ExamSummary attempt={attempt} /><section><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold text-white">{reviewAll ? 'Review All Questions' : `Wrong Answers (${wrong.length})`}</h2><p className="mt-1 text-sm text-slate-500">Review snapshots stay understandable even if the original question changes later.</p></div><Button variant="ghost" onClick={() => setReviewAll((value) => !value)}>{reviewAll ? 'Show Wrong Only' : 'Review All Questions'}</Button></div><div className="space-y-4">{visible.map((question) => <WrongAnswerCard key={question.attemptQuestionId} question={question} />)}{visible.length === 0 && <Card className="p-10 text-center"><div className="text-2xl">✓</div><p className="mt-2 font-bold text-brand-300">Perfect score — no wrong answers.</p></Card>}</div></section></div>
  );
}
