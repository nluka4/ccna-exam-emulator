import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { Modal } from '../components/Modal';
import { AnswerOption } from '../components/AnswerOption';
import { QuestionNavigator } from '../components/QuestionNavigator';
import { useAsync } from '../hooks/useAsync';
import { examsApi } from '../api/exams';
import { ExamQuestion } from '../types';
import { ApiRequestError } from '../api/client';

export function ExamPage() {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const { data: attempt, loading, error } = useAsync(() => examsApi.get(examId!), [examId]);

  const [questions, setQuestions] = useState<ExamQuestion[] | null>(null);
  const [position, setPosition] = useState(1);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (attempt) {
      if (attempt.status === 'COMPLETED') {
        navigate(`/exam/${attempt.id}/results`, { replace: true });
        return;
      }
      setQuestions(attempt.questions as ExamQuestion[]);
    }
  }, [attempt, navigate]);

  const current = useMemo(() => questions?.find((q) => q.position === position) ?? null, [questions, position]);

  const answeredPositions = useMemo(() => {
    const set = new Set<number>();
    questions?.forEach((q) => {
      if (q.selectedOptionLabels && q.selectedOptionLabels.length > 0) set.add(q.position);
    });
    return set;
  }, [questions]);

  const answeredCount = answeredPositions.size;
  const totalQuestions = questions?.length ?? 0;

  async function toggleOption(label: string) {
    if (!current || !examId || !questions) return;
    const multi = current.questionType === 'MULTIPLE_CHOICE';
    let nextLabels: string[];
    const currentLabels = current.selectedOptionLabels ?? [];
    if (multi) {
      nextLabels = currentLabels.includes(label) ? currentLabels.filter((l) => l !== label) : [...currentLabels, label];
    } else {
      nextLabels = [label];
    }

    setQuestions((prev) =>
      prev!.map((q) => (q.attemptQuestionId === current.attemptQuestionId ? { ...q, selectedOptionLabels: nextLabels } : q))
    );

    setSaving(true);
    try {
      await examsApi.submitAnswer(examId, current.attemptQuestionId, { selectedOptionLabels: nextLabels });
    } catch {
      // Non-fatal: local state still reflects the selection; user can retry navigation
    } finally {
      setSaving(false);
    }
  }

  async function handleFinish() {
    if (!examId) return;
    setFinishing(true);
    setFinishError(null);
    try {
      await examsApi.finish(examId);
      navigate(`/exam/${examId}/results`);
    } catch (err) {
      setFinishError(err instanceof ApiRequestError ? err.message : 'Could not finish exam');
      setFinishing(false);
      setConfirmOpen(false);
    }
  }

  if (loading) return <LoadingSpinner label="Loading exam…" />;
  if (error) return <ErrorMessage message={error} />;
  if (!current || !questions) return null;

  const unanswered = totalQuestions - answeredCount;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="text-sm text-slate-500">
            Question {position} / {totalQuestions}
          </div>
          <div className="text-xs text-slate-600 mt-0.5">
            {current.dayNumber && `Day ${current.dayNumber} — ${current.topicName}`}
            {saving && <span className="ml-2 text-brand-400">Saving…</span>}
          </div>
        </div>
        <Button variant="danger" onClick={() => setConfirmOpen(true)}>
          Finish Exam
        </Button>
      </div>

      <Card className="p-6 space-y-4">
        <p className="text-slate-100 text-lg leading-relaxed">{current.questionText}</p>
        <div className="space-y-2">
          {current.options.map((o) => (
            <AnswerOption
              key={o.label}
              label={o.label}
              text={o.text}
              selected={(current.selectedOptionLabels ?? []).includes(o.label)}
              multi={current.questionType === 'MULTIPLE_CHOICE'}
              onToggle={() => toggleOption(o.label)}
            />
          ))}
        </div>
      </Card>

      <div className="flex items-center justify-between">
        <Button variant="secondary" onClick={() => setPosition((p) => Math.max(1, p - 1))} disabled={position === 1}>
          ← Prev
        </Button>
        <Button
          variant="secondary"
          onClick={() => setPosition((p) => Math.min(totalQuestions, p + 1))}
          disabled={position === totalQuestions}
        >
          Next →
        </Button>
      </div>

      <Card className="p-5">
        <h3 className="text-sm font-medium text-slate-300 mb-3">Questions</h3>
        <QuestionNavigator
          totalQuestions={totalQuestions}
          currentPosition={position}
          answeredPositions={answeredPositions}
          onJump={setPosition}
        />
      </Card>

      <Modal
        open={confirmOpen}
        title="Finish exam?"
        onClose={() => setConfirmOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)} disabled={finishing}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleFinish} disabled={finishing}>
              {finishing ? 'Finishing…' : 'Finish Exam'}
            </Button>
          </>
        }
      >
        <p>
          You have answered {answeredCount} of {totalQuestions} questions.
          {unanswered > 0 && ` ${unanswered} question${unanswered === 1 ? ' is' : 's are'} unanswered.`}
        </p>
        <p className="mt-2">Are you sure you want to finish?</p>
        {finishError && (
          <div className="mt-3">
            <ErrorMessage message={finishError} />
          </div>
        )}
      </Modal>
    </div>
  );
}