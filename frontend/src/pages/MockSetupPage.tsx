import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiRequestError } from '../api/client';
import { mockExamsApi } from '../api/mockExams';
import { useAsync } from '../hooks/useAsync';
import { MockAvailability } from '../types';
import { BackButton } from '../components/BackButton';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';

const DEFAULT_COUNT = 75;
const PRESETS = [75, 100, 50, 25];

export function MockSetupPage() {
  const navigate = useNavigate();
  const active = useAsync(() => mockExamsApi.active(), []);
  const [count, setCount] = useState(DEFAULT_COUNT);
  const [input, setInput] = useState(String(DEFAULT_COUNT));
  const [availability, setAvailability] = useState<MockAvailability | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(null);
    const timer = setTimeout(() => {
      mockExamsApi.availability(count)
        .then((data) => { if (!cancelled) setAvailability(data); })
        .catch((err) => { if (!cancelled) setError(err instanceof ApiRequestError ? err.message : 'Could not check the question bank'); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [count]);

  function choose(next: number) {
    const max = availability?.maxQuestionCount ?? 500;
    const value = Math.min(max, Math.max(1, Math.round(next)));
    setCount(value); setInput(String(value));
  }

  async function start() {
    setStarting(true); setError(null);
    try {
      const state = await mockExamsApi.start(count);
      navigate(`/mock/${state.id}`);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'MOCK_IN_PROGRESS') {
        const attemptId = (err.details as { attemptId?: string } | undefined)?.attemptId;
        if (attemptId) { navigate(`/mock/${attemptId}`); return; }
      }
      if (err instanceof ApiRequestError && err.code === 'INSUFFICIENT_QUESTIONS') {
        setAvailability((current) => current ? { ...current, ...(err.details as MockAvailability) } : current);
      }
      setError(err instanceof ApiRequestError ? err.message : 'Unable to start the mock exam');
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <BackButton to="/" />
      <div><p className="text-xs font-bold uppercase tracking-wider text-brand-400">CCNA 200-301 v1.1 blueprint</p><h1 className="mt-1 text-3xl font-black text-white">CCNA Mock Exam</h1><p className="mt-2 text-sm leading-6 text-slate-500">A timed, blueprint-weighted exam drawn from every eligible course and imported question. Questions only: labs and items without a verified answer are left out. Results are practice scores, not Cisco's scoring.</p></div>

      {active.data && <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4"><div><p className="font-bold text-amber-200">A mock exam is in progress</p><p className="mt-1 text-sm text-amber-100/60">Question {active.data.currentPosition} of {active.data.totalQuestions}. The timer keeps running on the server.</p></div><Link to={`/mock/${active.data.id}`} className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-4 py-2 text-sm font-bold text-amber-100 hover:bg-amber-400/20">Resume →</Link></div>}

      <Card className="p-6">
        <h2 className="font-bold text-white">Number of questions</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {PRESETS.map((preset) => <button key={preset} type="button" onClick={() => choose(preset)} className={`rounded-lg border px-3 py-2 text-sm font-semibold ${count === preset ? 'border-brand-400 bg-brand-500/15 text-brand-300' : 'border-ink-600 bg-ink-900/40 text-slate-400 hover:border-ink-500'}`}>{preset}{preset === (availability?.defaultQuestionCount ?? DEFAULT_COUNT) ? ' (default)' : ''}</button>)}
          <label className="ml-2 flex items-center gap-2 text-sm text-slate-400">Custom<input type="number" min={1} max={availability?.maxQuestionCount ?? 500} value={input} onChange={(event) => setInput(event.target.value)} onBlur={() => choose(Number(input) || 1)} onKeyDown={(event) => { if (event.key === 'Enter') choose(Number(input) || 1); }} className="w-24 rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-white" /></label>
        </div>
        <ul className="mt-4 grid gap-1 text-xs text-slate-500 sm:grid-cols-2">
          <li>⏱ {availability?.durationMinutes ?? 120}-minute timer kept by the server; the exam submits itself at the deadline.</li>
          <li>→ One question at a time. You can change your answer until you press Next; earlier questions are then locked.</li>
          <li>∅ Unanswered questions count as incorrect.</li>
          <li>⟳ Refreshing or closing the browser resumes at the same question.</li>
        </ul>
      </Card>

      <Card className="p-6">
        <div className="flex items-center justify-between"><h2 className="font-bold text-white">Questions by blueprint domain</h2>{loading && <span className="text-xs text-slate-500">Checking…</span>}</div>
        {!availability && loading && <LoadingSpinner label="Checking the question bank…" />}
        {availability && <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead><tr className="border-b border-ink-600 text-left text-slate-400"><th className="px-3 py-2 font-medium">Domain</th><th className="px-3 py-2 font-medium">Weight</th><th className="px-3 py-2 font-medium">Required</th><th className="px-3 py-2 font-medium">Eligible</th><th className="px-3 py-2 font-medium">Status</th></tr></thead>
          <tbody>{availability.domains.map((domain) => <tr key={domain.domain} className="border-b border-ink-700/70"><td className="px-3 py-2 text-slate-200">{domain.label}</td><td className="px-3 py-2 text-slate-400">{domain.weight}%</td><td className="px-3 py-2 font-semibold text-white">{domain.required}</td><td className="px-3 py-2">{domain.eligible}</td><td className={`px-3 py-2 text-xs font-semibold ${domain.deficit > 0 ? 'text-red-300' : 'text-brand-300'}`}>{domain.deficit > 0 ? `Short by ${domain.deficit}` : 'OK'}</td></tr>)}</tbody>
          <tfoot><tr><td className="px-3 py-2 text-slate-400">Total</td><td className="px-3 py-2 text-slate-400">100%</td><td className="px-3 py-2 font-semibold text-white">{availability.requestedCount}</td><td className="px-3 py-2">{availability.totalEligible}</td><td /></tr></tfoot></table></div>}

        {availability && !availability.feasible && <div className="mt-5 rounded-xl border border-red-800/60 bg-red-950/30 p-4 text-sm text-red-100">
          <p className="font-semibold">The question bank cannot fill a {availability.requestedCount}-question mock with the blueprint weights.</p>
          {availability.largestFeasibleCount > 0
            ? <div className="mt-3 flex flex-wrap items-center gap-3"><span>The largest count it can support is <strong>{availability.largestFeasibleCount}</strong>.</span><Button variant="secondary" onClick={() => choose(availability.largestFeasibleCount)}>Use {availability.largestFeasibleCount} questions</Button></div>
            : <p className="mt-2">Not even one weighted question set is possible yet.</p>}
          <p className="mt-3 text-xs text-red-200/70">Add questions or fix ineligible ones (domain, unknown answers, OCR review, exhibits) in the <Link to="/questions?mockEligible=false" className="underline">question bank</Link>.</p>
        </div>}

        {error && <div className="mt-5"><ErrorMessage message={error} /></div>}
        <div className="mt-6 flex justify-end"><Button onClick={() => void start()} disabled={starting || loading || !availability?.feasible || Boolean(active.data)}>{starting ? 'Starting…' : `Start ${count}-question mock`}</Button></div>
      </Card>
    </div>
  );
}
