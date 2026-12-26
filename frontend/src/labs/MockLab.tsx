import { useCallback, useEffect, useState } from 'react';
import { ApiRequestError } from '../api/client';
import { labsApi } from '../api/labs';
import { Button } from '../components/Button';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Modal } from '../components/Modal';
import { LabSession } from './types';
import { LabWorkspace } from './LabWorkspace';
import { useLabConsole } from './useLabConsole';

interface Props {
  sessionId: string;
  position: number;
  total: number;
  /** Questions other than this one that would end up unanswered. */
  otherUnanswered: number;
  clock: string;
  lowTime: boolean;
  busy: boolean;
  error: string | null;
  onNext: () => Promise<void>;
  onSubmit: () => Promise<void>;
  /** The server closed the lab: reload the exam to see where it stands. */
  onClosed: () => void;
}

/** A lab as one position of a mock exam: no hints, checks, reset or results. */
export function MockLab(props: Props) {
  const { sessionId, onClosed } = props;
  const [session, setSession] = useState<LabSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setError(null);
      const next = await labsApi.get(sessionId);
      if (next.status === 'COMPLETED') onClosed(); else setSession(next);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'LAB_LOCKED') onClosed();
      else setError(err instanceof ApiRequestError ? err.message : 'The lab could not be loaded');
    }
  }, [sessionId, onClosed]);
  useEffect(() => { void load(); }, [load]);
  if (error) return <ErrorMessage message={error} onRetry={() => void load()} />;
  if (!session) return <LoadingSpinner label="Loading the lab…" />;
  return <Running {...props} session={session} />;
}

function Running({ session, position, total, otherUnanswered, clock, lowTime, busy, error, onNext, onSubmit, onClosed }: Props & { session: LabSession }) {
  const lab = useLabConsole(session, onClosed);
  const [confirm, setConfirm] = useState<null | 'next' | 'submit'>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const last = position >= total;
  const small = '!px-3 !py-1.5';

  async function leave(action: () => Promise<void>) {
    setConfirm(null); setFailure(null); setWaiting(true);
    try {
      // Every typed command must be confirmed before the lab is closed.
      await lab.settled();
    } catch {
      setWaiting(false);
      setFailure('Your last command has not been confirmed by the server. Try again before you leave this lab.');
      return;
    }
    await action();
    setWaiting(false);
  }
  return (
    <>
      <LabWorkspace mock session={session} lab={lab} header={<>
        <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-fg">Question {position} of {total}<span className="ml-3 hidden font-normal text-slate-500 sm:inline">CCNA Mock Exam · Lab</span></p></div>
        <span className={`rounded-md border px-2.5 py-1 font-mono text-sm font-semibold tabular-nums ${lowTime ? 'border-red-500/60 bg-red-500/10 text-red-200' : 'border-ink-600 text-fg'}`} title="Time remaining (server clock)">{clock}</span>
        <Button variant="ghost" className={small} onClick={() => setConfirm('submit')} disabled={busy || waiting}>Submit exam</Button>
        <Button className={small} onClick={() => setConfirm('next')} disabled={busy || waiting}>{busy || waiting ? 'Saving…' : last ? 'Finish exam' : 'Next →'}</Button>
        {(failure || error) && <p role="alert" className="w-full text-sm text-red-300">{failure ?? error}</p>}
      </>} />
      <Modal open={confirm === 'next'} title={last ? 'Submit the exam?' : 'Close this lab?'} onClose={() => setConfirm(null)} footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>Keep working</Button><Button variant={last ? 'danger' : 'primary'} onClick={() => void leave(onNext)}>{last ? 'Submit exam' : lab.changed ? 'Submit lab and continue' : 'Skip lab'}</Button></>}>
        <p>{lab.changed ? 'Your current configuration is submitted, and this lab closes permanently.' : 'You have not changed any configuration. If you continue, this lab closes permanently and earns no points.'} {last ? 'This is the last question, so the exam ends.' : 'You cannot come back to it.'}</p>
        {last && otherUnanswered > 0 && <p className="mt-2">{otherUnanswered} other question(s) are unanswered and count as incorrect.</p>}
      </Modal>
      <Modal open={confirm === 'submit'} title="Submit the exam now?" onClose={() => setConfirm(null)} footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>Continue exam</Button><Button variant="danger" onClick={() => void leave(onSubmit)}>Submit now</Button></>}>
        <p>This lab is submitted as it stands, and the exam ends. {otherUnanswered + (lab.changed ? 0 : 1)} unanswered question(s) will count as incorrect.</p>
      </Modal>
    </>
  );
}
