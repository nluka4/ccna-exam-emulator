import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ApiRequestError } from '../api/client';
import { mockExamsApi } from '../api/mockExams';
import { AnswerSubmission, DragDropPair, ExamQuestion, MockState } from '../types';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { ExamQuestionView } from '../components/ExamQuestionView';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Modal } from '../components/Modal';
import { MockLab } from '../labs/MockLab';
import { formatCountdown, remainingSeconds, serverClockOffset } from '../utils/timer';

type Confirm = null | 'skip' | 'last' | 'submit';

function submissionFor(question: ExamQuestion): AnswerSubmission | undefined {
  // Lab work is already on the server; the last accepted state is what counts.
  if (question.questionType === 'LAB') return undefined;
  return question.questionType === 'DRAG_AND_DROP'
    ? { dragDropResponse: question.dragDropResponse }
    : { selectedOptionLabels: question.selectedOptionLabels };
}

export function MockExamPage() {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const [state, setState] = useState<MockState | null>(null);
  const [current, setCurrent] = useState<ExamQuestion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [offset, setOffset] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(null);
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());
  const expiring = useRef(false);

  const accept = useCallback((next: MockState) => {
    if (next.status === 'COMPLETED') {
      navigate(`/mock/${next.id}/results`, { replace: true });
      return;
    }
    setOffset(serverClockOffset(next.serverNow));
    setState(next);
    setCurrent(next.current);
  }, [navigate]);

  const load = useCallback(async () => {
    if (!examId) return;
    try { setError(null); accept(await mockExamsApi.get(examId)); }
    catch (err) { setError(err instanceof ApiRequestError ? err.message : 'Unable to load the mock exam'); }
  }, [examId, accept]);

  useEffect(() => { void load(); }, [load]);
  const reload = useCallback(() => { void load(); }, [load]);

  // Countdown driven by the server deadline; at zero the server finalizes the attempt.
  useEffect(() => {
    if (!state?.deadlineAt) return;
    const tick = () => {
      const seconds = remainingSeconds(state.deadlineAt, offset);
      setRemaining(seconds);
      // The clock can read zero just before the server's deadline, so ask until the exam has closed.
      if (seconds === 0 && !expiring.current) {
        expiring.current = true;
        void load().finally(() => { expiring.current = false; });
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [state?.deadlineAt, offset, load]);

  function persist(question: ExamQuestion) {
    if (!examId) return;
    const position = question.position;
    const submission = submissionFor(question);
    if (!submission) return;
    saveChain.current = saveChain.current
      .catch(() => undefined)
      .then(() => mockExamsApi.saveAnswer(examId, position, submission))
      .then((next) => { if (next.status === 'COMPLETED' || next.currentPosition !== position) accept(next); })
      .catch((err) => {
        if (err instanceof ApiRequestError && ['EXAM_EXPIRED', 'EXAM_COMPLETED', 'QUESTION_LOCKED'].includes(err.code)) { void load(); return; }
        setActionError(err instanceof ApiRequestError ? err.message : 'Your answer could not be saved');
      });
  }

  function update(patch: Partial<ExamQuestion>) {
    if (!current) return;
    const next = { ...current, ...patch };
    setCurrent(next);
    setActionError(null);
    persist(next);
  }

  function toggleOption(label: string) {
    if (!current) return;
    const selected = current.questionType === 'MULTIPLE_CHOICE'
      ? current.selectedOptionLabels.includes(label) ? current.selectedOptionLabels.filter((item) => item !== label) : [...current.selectedOptionLabels, label]
      : [label];
    update({ selectedOptionLabels: selected, answered: selected.length > 0 });
  }

  function changeDragDrop(pairs: DragDropPair[]) {
    update({ dragDropResponse: pairs, answered: pairs.length > 0 });
  }

  async function advance() {
    if (!examId || !current || !state) return;
    setBusy(true); setConfirm(null); setActionError(null);
    try {
      await saveChain.current.catch(() => undefined);
      accept(await mockExamsApi.advance(examId, current.position, submissionFor(current)));
    } catch (err) {
      setActionError(err instanceof ApiRequestError ? err.message : 'Could not move to the next question');
      void load();
    } finally {
      setBusy(false);
    }
  }

  async function submitNow() {
    if (!examId) return;
    setBusy(true); setConfirm(null);
    try {
      await saveChain.current.catch(() => undefined);
      accept(await mockExamsApi.submit(examId));
    } catch (err) {
      setActionError(err instanceof ApiRequestError ? err.message : 'Could not submit the exam');
    } finally {
      setBusy(false);
    }
  }

  function onNext() {
    if (!current || !state) return;
    if (current.position >= state.totalQuestions) setConfirm('last');
    else if (!current.answered) setConfirm('skip');
    else void advance();
  }

  if (error) return <ErrorMessage message={error} onRetry={() => void load()} />;
  if (!state || !current) return <LoadingSpinner label="Restoring your mock exam…" />;

  const last = current.position >= state.totalQuestions;
  const lowTime = remaining !== null && remaining <= 300;
  const answeredLocal = state.answeredCount - (state.current?.answered ? 1 : 0) + (current.answered ? 1 : 0);
  const unansweredTotal = state.totalQuestions - answeredLocal;
  const skippedEarlier = unansweredTotal - (current.answered ? 0 : 1) - (state.totalQuestions - current.position);
  if (current.questionType === 'LAB' && current.labSessionId) {
    return (
      <MockLab
        key={current.labSessionId} sessionId={current.labSessionId} position={current.position} total={state.totalQuestions}
        otherUnanswered={state.totalQuestions - state.answeredCount - (state.current?.answered ? 0 : 1)}
        clock={formatCountdown(remaining)} lowTime={lowTime} busy={busy} error={actionError} onNext={advance} onSubmit={submitNow} onClosed={reload}
      />
    );
  }
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="sticky top-[61px] z-20 -mx-4 flex flex-wrap items-center justify-between gap-4 border-b border-ink-700 bg-ink-950/90 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
        <div><p className="text-xs font-bold uppercase tracking-wider text-brand-400">CCNA Mock Exam</p><p className="mt-0.5 text-sm font-semibold text-white">Question {current.position} of {state.totalQuestions}</p></div>
        <div className="hidden flex-1 px-4 sm:block"><div className="h-2 overflow-hidden rounded-full bg-ink-700"><div className="h-full bg-brand-500" style={{ width: `${((current.position - 1) / state.totalQuestions) * 100}%` }} /></div></div>
        <div className={`rounded-lg border px-3 py-1.5 font-mono text-lg font-bold tabular-nums ${lowTime ? 'border-red-500/60 bg-red-500/10 text-red-200' : 'border-ink-600 text-white'}`} aria-live="polite" title="Time remaining (server clock)">{formatCountdown(remaining)}</div>
        <Button variant="ghost" onClick={() => setConfirm('submit')} disabled={busy}>Submit exam</Button>
      </div>

      {actionError && <ErrorMessage message={actionError} />}
      <Card className="p-5 sm:p-7">
        {current.domainLabel && <p className="mb-3 text-xs text-slate-500">{current.domainLabel}</p>}
        <ExamQuestionView question={current} onToggleOption={toggleOption} onDragDropChange={changeDragDrop} disabled={busy} />
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">Previous questions are locked. Your answer is saved as you change it.</p>
        <Button onClick={onNext} disabled={busy}>{busy ? 'Saving…' : last ? 'Submit exam' : 'Next →'}</Button>
      </div>

      <Modal open={confirm === 'skip'} title="Skip this question?" onClose={() => setConfirm(null)} footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>Keep answering</Button><Button onClick={() => void advance()}>Skip question</Button></>}>
        <p>You have not answered question {current.position}. If you continue, it is locked and counts as incorrect.</p>
      </Modal>
      <Modal open={confirm === 'last'} title="Submit the exam?" onClose={() => setConfirm(null)} footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>Go back</Button><Button variant="danger" onClick={() => void advance()}>Submit exam</Button></>}>
        <p>This is the last question{current.answered ? '' : ', and it is unanswered'}. Submitting ends the exam and shows your practice score.</p>
        {skippedEarlier > 0 && <p className="mt-2">{skippedEarlier} earlier question(s) were skipped and count as incorrect.</p>}
      </Modal>
      <Modal open={confirm === 'submit'} title="Submit the exam now?" onClose={() => setConfirm(null)} footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>Continue exam</Button><Button variant="danger" onClick={() => void submitNow()}>Submit now</Button></>}>
        <p>You are on question {current.position} of {state.totalQuestions}. {unansweredTotal} unanswered question(s) will count as incorrect.</p>
      </Modal>
    </div>
  );
}
