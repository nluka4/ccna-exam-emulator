import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiRequestError } from '../api/client';
import { labsApi } from '../api/labs';
import { BackButton } from '../components/BackButton';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAsync } from '../hooks/useAsync';
import { percent } from '../labs/LabReview';
import { formatDuration } from '../labs/terminalLogic';
import { formatDate } from '../utils/format';

type Timing = 'none' | 'stopwatch' | 'limit';

export function LabStartPage() {
  const { labId } = useParams<{ labId: string }>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { data: labs, loading, error, refetch } = useAsync(() => labsApi.catalog(), [labId]);
  const history = useAsync(() => labsApi.history(labId!), [labId]);
  const [timing, setTiming] = useState<Timing>('none');
  const [minutes, setMinutes] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  if (loading) return <LoadingSpinner label="Loading the lab…" />;
  if (error) return <ErrorMessage message={error} onRetry={refetch} />;
  const lab = labs?.find((item) => item.id === labId);
  if (!lab) return <ErrorMessage message="This lab does not exist." />;
  const set = params.get('set')?.split(',').filter(Boolean) ?? [];
  const place = set.indexOf(lab.id);
  const limit = Math.min(180, Math.max(1, Math.round(Number(minutes) || lab.estimatedMinutes || 10)));

  async function start(fresh: boolean) {
    setBusy(true); setFailure(null);
    try {
      const session = await labsApi.start(lab!.id, { fresh, ...(fresh && timing === 'limit' ? { timeLimitMinutes: limit } : {}) });
      const query = new URLSearchParams();
      if (set.length > 0) query.set('set', set.join(','));
      if (timing === 'stopwatch') query.set('clock', '1');
      navigate(`/labs/session/${session.id}${query.size > 0 ? `?${query}` : ''}`);
    } catch (err) {
      setFailure(err instanceof ApiRequestError ? err.message : 'The lab could not be started');
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <BackButton to="/labs" />
      <div><p className="text-xs font-bold uppercase tracking-wider text-brand-400">{place >= 0 ? `Lab ${place + 1} of ${set.length} in this set` : lab.domainLabel}</p><h1 className="mt-1 text-3xl font-black text-white">{lab.title}</h1><p className="mt-2 text-sm text-slate-500">{lab.taskCount} tasks · {lab.deviceCount} devices · about {lab.estimatedMinutes} minutes</p></div>
      {!lab.ready ? <Card className="p-6 text-sm text-amber-200">{lab.unavailableReason}</Card> : <Card className="p-6">
        {lab.activeSessionId && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100"><span>You have unfinished work in this lab.</span><Button disabled={busy} onClick={() => void start(false)}>Continue</Button></div>}
        <fieldset><legend className="font-bold text-white">Timing</legend><div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-slate-300">
          {([['none', 'No clock'], ['stopwatch', 'Stopwatch'], ['limit', 'Time limit']] as const).map(([value, label]) => <label key={value} className="flex items-center gap-2"><input type="radio" name="timing" checked={timing === value} onChange={() => setTiming(value)} />{label}</label>)}
          {timing === 'limit' && <label className="flex items-center gap-2">Minutes<input type="number" min={1} max={180} value={minutes} placeholder={String(lab.estimatedMinutes ?? 10)} onChange={(event) => setMinutes(event.target.value)} className="w-20 rounded-lg border border-ink-600 bg-ink-900 px-3 py-1.5 text-white" /></label>}
        </div></fieldset>
        {failure && <div className="mt-4"><ErrorMessage message={failure} /></div>}
        <div className="mt-6 flex justify-end"><Button variant={lab.activeSessionId ? 'ghost' : 'primary'} disabled={busy} onClick={() => void start(true)}>{busy ? 'Starting…' : lab.activeSessionId ? 'Start over' : lab.attempts > 0 ? 'Start a new attempt' : 'Start lab'}</Button></div>
        {lab.activeSessionId && <p className="mt-2 text-right text-xs text-slate-500">Starting over grades and closes the unfinished attempt.</p>}
      </Card>}
      {history.data && history.data.length > 0 && <Card className="p-6"><h2 className="font-bold text-white">Earlier attempts</h2><table className="mt-3 w-full text-left text-sm"><thead><tr className="border-b border-ink-600 text-slate-400">{['Finished', 'Score', 'Time', ''].map((title) => <th key={title} className="py-2 font-medium">{title}</th>)}</tr></thead><tbody>{history.data.map((item) => <tr key={item.id} className="border-b border-ink-700/70"><td className="py-2">{formatDate(item.completedAt)}</td><td className="py-2 font-semibold text-white">{percent(item.fraction)}</td><td className="py-2">{formatDuration(item.timeSeconds)}</td><td className="py-2 text-right"><Link to={`/labs/session/${item.id}`} className="font-semibold text-brand-400 hover:text-brand-300">Review</Link></td></tr>)}</tbody></table></Card>}
    </div>
  );
}
