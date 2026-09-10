import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ApiRequestError } from '../api/client';
import { examsApi } from '../api/exams';
import { ExamQuestion } from '../types';
import { useAsync } from '../hooks/useAsync';
import { AnswerOption } from '../components/AnswerOption';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Modal } from '../components/Modal';
import { QuestionNavigator } from '../components/QuestionNavigator';

export function ExamPage() {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const { data: attempt, loading, error, refetch } = useAsync(() => examsApi.get(examId!), [examId]);
  const [questions, setQuestions] = useState<ExamQuestion[] | null>(null);
  const [position, setPosition] = useState(1);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);

  const storageKey = examId ? `ccna-exam-position:${examId}` : null;

  useEffect(() => {
    if (!attempt) return;
    if (attempt.status === 'COMPLETED') {
      navigate(`/exam/${attempt.id}/results`, { replace: true });
      return;
    }
    setQuestions(attempt.questions as ExamQuestion[]);
    if (storageKey) {
      const saved = Number(localStorage.getItem(storageKey));
      if (Number.isInteger(saved) && saved >= 1 && saved <= attempt.totalQuestions) setPosition(saved);
    }
  }, [attempt, navigate, storageKey]);

  useEffect(() => {
    if (storageKey) localStorage.setItem(storageKey, String(position));
  }, [position, storageKey]);

  const current = useMemo(() => questions?.find((question) => question.position === position) ?? null, [questions, position]);
  const answeredPositions = useMemo(() => new Set(questions?.filter((question) => question.selectedOptionLabels.length > 0).map((question) => question.position) ?? []), [questions]);
  const answeredCount = answeredPositions.size;
  const totalQuestions = questions?.length ?? 0;
  const unanswered = totalQuestions - answeredCount;

  async function selectOption(label: string) {
    if (!current || !questions || !examId || saving) return;
    const previous = current.selectedOptionLabels;
    const next = current.questionType === 'MULTIPLE_CHOICE'
      ? previous.includes(label) ? previous.filter((item) => item !== label) : [...previous, label]
      : [label];

    setSaveError(null);
    setQuestions((items) => items?.map((question) => question.attemptQuestionId === current.attemptQuestionId ? { ...question, selectedOptionLabels: next } : question) ?? null);
    setSaving(true);
    try {
      await examsApi.submitAnswer(examId, current.attemptQuestionId, next);
    } catch (err) {
      setQuestions((items) => items?.map((question) => question.attemptQuestionId === current.attemptQuestionId ? { ...question, selectedOptionLabels: previous } : question) ?? null);
      setSaveError(err instanceof ApiRequestError ? `${err.message}. Your last change was reverted.` : 'Answer could not be saved. Your last change was reverted.');
    } finally {
      setSaving(false);
    }
  }

  async function finish() {
    if (!examId) return;
    setFinishing(true); setFinishError(null);
    try {
      await examsApi.finish(examId);
      if (storageKey) localStorage.removeItem(storageKey);
      navigate(`/exam/${examId}/results`, { replace: true });
    } catch (err) {
      setFinishError(err instanceof ApiRequestError ? err.message : 'Unable to finish the exam');
      setFinishing(false);
    }
  }

  if (loading) return <LoadingSpinner label="Restoring active exam…" />;
  if (error) return <ErrorMessage message={error} onRetry={refetch} />;
  if (!questions || !current) return <ErrorMessage message="This exam does not contain any questions." />;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold text-brand-400">Question {position} / {totalQuestions}</p><p className="mt-1 text-xs text-slate-500">Day {current.dayNumber} — {current.topicName}{saving && <span className="ml-2 text-brand-300">Saving…</span>}</p></div><Button variant="danger" onClick={() => setFinishOpen(true)} disabled={saving}>Finish Exam</Button></div>
      {saveError && <ErrorMessage message={saveError} />}
      <Card className="p-5 sm:p-7"><p className="text-lg font-semibold leading-8 text-white">{current.questionText}</p>{current.questionType === 'MULTIPLE_CHOICE' && <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-amber-300">Select all answers that apply</p>}<div className="mt-5 space-y-3">{current.options.map((option) => <AnswerOption key={option.label} label={option.label} text={option.text} selected={current.selectedOptionLabels.includes(option.label)} multi={current.questionType === 'MULTIPLE_CHOICE'} onToggle={() => void selectOption(option.label)} disabled={saving} />)}</div></Card>
      <div className="flex items-center justify-between gap-3"><Button variant="secondary" onClick={() => setPosition((value) => Math.max(1, value - 1))} disabled={position === 1 || saving}>← Previous</Button><Button variant="secondary" onClick={() => setPosition((value) => Math.min(totalQuestions, value + 1))} disabled={position === totalQuestions || saving}>Next →</Button></div>
      <Card className="p-5"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-bold text-white">Question Navigator</h2><span className="text-xs text-slate-500">{answeredCount}/{totalQuestions} answered</span></div><QuestionNavigator totalQuestions={totalQuestions} currentPosition={position} answeredPositions={answeredPositions} onJump={setPosition} /></Card>
      <Modal open={finishOpen} title="Finish exam?" onClose={() => !finishing && setFinishOpen(false)} footer={<><Button variant="ghost" onClick={() => setFinishOpen(false)} disabled={finishing}>Cancel</Button><Button variant="danger" onClick={() => void finish()} disabled={finishing}>{finishing ? 'Finishing…' : 'Finish Exam'}</Button></>}><p>You have answered <strong className="text-white">{answeredCount} of {totalQuestions}</strong> questions.</p><p className="mt-2">{unanswered > 0 ? `${unanswered} unanswered question${unanswered === 1 ? '' : 's'} will count as incorrect.` : 'Every question has an answer.'}</p><p className="mt-2">Are you sure you want to finish?</p>{finishError && <div className="mt-4"><ErrorMessage message={finishError} /></div>}</Modal>
    </div>
  );
}
