import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiRequestError } from '../api/client';
import { labsApi } from '../api/labs';
import { BackButton } from '../components/BackButton';
import { Button } from '../components/Button';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Modal } from '../components/Modal';
import { LabReviewCard, ObjectiveList, percent } from '../labs/LabReview';
import { LabWorkspace } from '../labs/LabWorkspace';
import { LabGrade, LabSession } from '../labs/types';
import { useLabConsole } from '../labs/useLabConsole';
import { formatCountdown, remainingSeconds, serverClockOffset } from '../utils/timer';

export function LabSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [params] = useSearchParams();
  const [session, setSession] = useState<LabSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setError(null); setSession(await labsApi.get(sessionId!)); }
    catch (err) { setError(err instanceof ApiRequestError ? err.message : 'The lab could not be loaded'); }
  }, [sessionId]);
  useEffect(() => { setSession(null); void load(); }, [load]);

  if (error) return <div className="mx-auto max-w-3xl space-y-4 p-6"><BackButton to="/labs" /><ErrorMessage message={error} onRetry={() => void load()} /></div>;
  if (!session) return <LoadingSpinner label="Loading the lab…" />;
  const set = params.get('set')?.split(',').filter(Boolean) ?? [];
  if (session.status === 'COMPLETED' && session.review) {
    const next = set[set.indexOf(session.externalId ?? '') + 1];
    const query = set.length > 0 ? `?set=${set.join(',')}` : '';
    return (
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><BackButton to={session.mode === 'MOCK' ? '/' : '/labs'} />{session.mode === 'PRACTICE' && <div className="flex gap-2"><Link to={`/labs/${session.externalId}${query}`} className="rounded-lg border border-ink-600 px-4 py-2 text-sm font-semibold hover:border-ink-500">Try again</Link>{next && set.includes(session.externalId ?? '') && <Link to={`/labs/${next}${query}`} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-bold text-ink-950 hover:bg-brand-400">Next lab in the set →</Link>}</div>}</div>
        <div><p className="text-xs font-bold uppercase tracking-wider text-brand-400">Lab review</p><h1 className="mt-1 text-2xl font-black text-white">{session.review.title}</h1></div>
        <LabReviewCard review={session.review} history={session.history} />
      </div>
    );
  }
  return <ActiveLab key={`${session.id}-${session.startedAt}-${session.history.length === 0 ? session.revision : 'open'}`} session={session} stopwatch={params.get('clock') === '1'} onSession={setSession} onReload={load} />;
}

function ActiveLab({ session, stopwatch, onSession, onReload }: { session: LabSession; stopwatch: boolean; onSession: (session: LabSession) => void; onReload: () => Promise<void> }) {
  const navigate = useNavigate();
  const lab = useLabConsole(session, () => void onReload());
  const [offset] = useState(() => serverClockOffset(session.serverNow));
  const [now, setNow] = useState(Date.now());
  const [dialog, setDialog] = useState<null | 'reset' | 'submit' | 'hints' | 'check'>(null);
  const [grade, setGrade] = useState<LabGrade | null>(null);
  const [hints, setHints] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const remaining = remainingSeconds(session.deadlineAt, offset, now);

  useEffect(() => {
    if (!stopwatch && !session.deadlineAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [stopwatch, session.deadlineAt]);
  // The clock can read zero just before the server's deadline, so ask every second until the lab has closed.
  useEffect(() => { if (remaining === 0) void onReload(); }, [remaining, now, onReload]);

  async function act(action: () => Promise<void>) {
    setBusy(true); setFailure(null);
    try { await lab.settled(); await action(); }
    catch (err) { setFailure(err instanceof ApiRequestError ? err.message : 'The request failed. Your work is still stored.'); }
    finally { setBusy(false); }
  }
  const small = '!px-3 !py-1.5';
  return (
    <>
      <LabWorkspace session={session} lab={lab} header={<>
        <button type="button" onClick={() => navigate('/labs')} className="rounded-md border border-ink-600 px-2.5 py-1 text-sm font-semibold text-slate-300 hover:border-ink-500" title="Your work is stored">← Labs</button>
        <h1 className="min-w-0 flex-1 truncate text-sm font-bold text-white">{session.lab.title}</h1>
        {remaining !== null ? <span className={`rounded-md border px-2.5 py-1 font-mono text-sm font-bold tabular-nums ${remaining <= 60 ? 'border-red-500/60 text-red-200' : 'border-ink-600'}`} title="Time remaining">{formatCountdown(remaining)}</span> : stopwatch && <span className="rounded-md border border-ink-600 px-2.5 py-1 font-mono text-sm tabular-nums" title="Elapsed time">{formatCountdown(Math.max(0, Math.floor((now + offset - Date.parse(session.startedAt)) / 1000)))}</span>}
        {session.hintTasks.length > 0 && <Button variant="ghost" className={small} onClick={() => setDialog('hints')}>Hints</Button>}
        <Button variant="ghost" className={small} onClick={() => setDialog('reset')} disabled={busy}>Reset</Button>
        <Button variant="secondary" className={small} disabled={busy} onClick={() => void act(async () => { setGrade(await labsApi.check(session.id)); setDialog('check'); })}>Check work</Button>
        <Button className={small} onClick={() => setDialog('submit')} disabled={busy}>Submit lab</Button>
        {failure && <p role="alert" className="w-full text-sm text-red-300">{failure}</p>}
      </>} />
      <Modal open={dialog === 'reset'} title="Reset this lab?" onClose={() => setDialog(null)} footer={<><Button variant="ghost" onClick={() => setDialog(null)}>Keep working</Button><Button variant="danger" onClick={() => { setDialog(null); void act(async () => onSession(await labsApi.reset(session.id))); }}>Reset lab</Button></>}>
        <p>Every device returns to its starting configuration, and the console history is erased. This cannot be undone.</p>
      </Modal>
      <Modal open={dialog === 'submit'} title="Submit this lab?" onClose={() => setDialog(null)} footer={<><Button variant="ghost" onClick={() => setDialog(null)}>Keep working</Button><Button onClick={() => { setDialog(null); void act(async () => onSession(await labsApi.submit(session.id))); }}>Submit lab</Button></>}>
        <p>{lab.changed ? 'Your current configuration is graded, and this attempt ends.' : 'You have not changed any configuration, so this attempt earns no points.'} You can start a new attempt at any time.</p>
      </Modal>
      <Modal open={dialog === 'hints'} title="Hints" onClose={() => setDialog(null)} footer={<Button variant="ghost" onClick={() => setDialog(null)}>Close</Button>}>
        <ul className="max-h-[60vh] space-y-3 overflow-auto">{session.lab.tasks.map((task, index) => session.hintTasks.includes(task.id) && <li key={task.id}><p className="font-semibold text-white">Task {index + 1}</p>{hints[task.id] ? hints[task.id]!.map((hint) => <p key={hint} className="mt-1">{hint}</p>) : <button type="button" className="mt-1 font-semibold text-brand-400 hover:text-brand-300" onClick={() => void act(async () => { const result = await labsApi.hint(session.id, task.id); setHints((current) => ({ ...current, [task.id]: result.hints })); })}>Show hint</button>}</li>)}</ul>
      </Modal>
      <Modal open={dialog === 'check' && grade !== null} title={`Current result: ${percent(grade?.fraction ?? 0)}`} onClose={() => setDialog(null)} footer={<Button onClick={() => setDialog(null)}>Keep working</Button>}>
        {grade && <div className="max-h-[60vh] overflow-auto pr-1"><ObjectiveList grade={grade} tasks={session.lab.tasks} /></div>}
      </Modal>
    </>
  );
}
