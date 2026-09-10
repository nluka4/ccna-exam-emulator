<<<<<<< HEAD
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { BackButton } from '../components/BackButton';
import { Card } from '../components/Card';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { Button } from '../components/Button';
import { WrongAnswerCard } from '../components/WrongAnswerCard';
import { useAsync } from '../hooks/useAsync';
import { examsApi } from '../api/exams';
import { ExamReviewQuestion } from '../types';

export function ExamResultsPage({ backTo }: { backTo: string }) {
  const { examId: id } = useParams<{ examId: string }>();
  const { data: attempt, loading, error } = useAsync(() => examsApi.get(id!), [id]);
  const [showAllReview, setShowAllReview] = useState(false);

  if (loading) return <LoadingSpinner label="Loading results…" />;
  if (error) return <ErrorMessage message={error} />;
  if (!attempt) return null;

  const questions = attempt.questions as ExamReviewQuestion[];
  const wrongQuestions = questions.filter((q) => !q.isCorrect);

  return (
    <div className="space-y-6">
      <BackButton to={backTo} />

      <Card className="p-8 text-center">
        <div className={`text-3xl font-bold ${attempt.passed ? 'text-brand-400' : 'text-red-400'}`}>
          {attempt.passed ? 'PASSED' : 'FAILED'}
        </div>
        <div className="text-4xl font-extrabold text-slate-100 mt-3">
          Score: {attempt.score} / 1000
        </div>
        <div className="flex justify-center gap-8 mt-6 text-sm">
          <Stat label="Correct" value={attempt.correctAnswers} />
          <Stat label="Incorrect" value={attempt.missedAnswers} />
          <Stat label="Percentage" value={`${attempt.percentage}%`} />
          <Stat label="Questions" value={attempt.totalQuestions} />
        </div>
      </Card>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-100">Wrong Answers ({wrongQuestions.length})</h2>
        <Button variant="ghost" onClick={() => setShowAllReview((s) => !s)}>
          {showAllReview ? 'Hide Correct Questions' : 'Review All Questions'}
        </Button>
      </div>

      <div className="space-y-4">
        {wrongQuestions.length === 0 && (
          <Card className="p-6 text-center text-slate-400">Perfect score — no wrong answers!</Card>
        )}
        {wrongQuestions.map((q, idx) => (
          <WrongAnswerCard key={q.attemptQuestionId} question={q} index={idx} />
        ))}

        {showAllReview && (
          <>
            <h3 className="text-sm font-medium text-slate-400 pt-2">Correct Questions</h3>
            {questions
              .filter((q) => q.isCorrect)
              .map((q, idx) => (
                <Card key={q.attemptQuestionId} className="p-5 border-brand-500/30">
                  <div className="text-sm text-slate-500 mb-1">Question {idx + 1}</div>
                  <p className="text-slate-100 mb-2">{q.questionText}</p>
                  <div className="text-sm">
                    <span className="text-slate-500">Your answer: </span>
                    <span className="text-brand-300">{(q.selectedOptionLabels ?? []).join(', ')}</span>
                  </div>
                </Card>
              ))}
          </>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <div className="text-xl font-bold text-slate-100">{value}</div>
      <div className="text-slate-500 text-xs mt-0.5">{label}</div>
    </div>
  );
}
=======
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
>>>>>>> origin/main
