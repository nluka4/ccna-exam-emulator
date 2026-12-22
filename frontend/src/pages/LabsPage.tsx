import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { labsApi } from '../api/labs';
import { mockExamsApi } from '../api/mockExams';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAsync } from '../hooks/useAsync';
import { percent } from '../labs/LabReview';
import { formatDuration } from '../labs/terminalLogic';
import { LabCatalogItem } from '../labs/types';
import { CCNA_DOMAINS } from '../utils/ccna';

const STATUS: Record<LabCatalogItem['status'], { label: string; className: string }> = {
  NEW: { label: 'Not started', className: 'border-ink-500 text-slate-400' },
  IN_PROGRESS: { label: 'In progress', className: 'border-amber-500/40 bg-amber-500/10 text-amber-200' },
  MISSED: { label: 'Needs another try', className: 'border-red-500/40 bg-red-500/10 text-red-200' },
  COMPLETED: { label: 'Completed', className: 'border-brand-500/40 bg-brand-500/10 text-brand-300' },
};
const examLabel = (exam: string | null) => (exam ? `Exam ${exam.replace(/^exam-/i, '').toUpperCase()}` : 'Example');

export function LabsPage() {
  const navigate = useNavigate();
  const { data: labs, loading, error, refetch } = useAsync(() => labsApi.catalog(), []);
  const { data: mock } = useAsync(() => mockExamsApi.active(), []);
  const [filters, setFilters] = useState({ exam: '', domain: '', tag: '', status: '', search: '' });
  const set = (name: keyof typeof filters) => (event: { target: { value: string } }) => setFilters((current) => ({ ...current, [name]: event.target.value }));

  const visible = useMemo(() => (labs ?? []).filter((lab) => (!filters.exam || (lab.exam ?? 'example') === filters.exam) && (!filters.domain || lab.domain === filters.domain) && (!filters.tag || lab.tags.includes(filters.tag)) && (!filters.status || lab.status === filters.status)
    && (!filters.search || `${lab.title} ${lab.id} ${lab.tags.join(' ')}`.toLowerCase().includes(filters.search.toLowerCase()))), [labs, filters]);

  if (loading) return <LoadingSpinner label="Loading labs…" />;
  if (error) return <ErrorMessage message={error} onRetry={refetch} />;
  if (!labs) return null;

  const paused = Boolean(mock && (mock.labCount ?? 0) > 0);
  const ready = visible.filter((lab) => lab.ready);
  const missed = ready.filter((lab) => lab.status === 'MISSED');
  const exams = [...new Set(labs.map((lab) => lab.exam ?? 'example'))];
  const tags = [...new Set(labs.flatMap((lab) => lab.tags))].sort();
  const runSet = (items: LabCatalogItem[]) => navigate(`/labs/${items[0]!.id}?set=${items.map((lab) => lab.id).join(',')}`);
  const field = 'rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-slate-200';
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-bold uppercase tracking-wider text-brand-400">Hands-on practice</p><h1 className="mt-1 text-3xl font-black text-white">Labs</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Configure simulated Cisco devices from their consoles. Labs are graded on the final state of the network, with credit for each requirement.</p></div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={paused || ready.length === 0} onClick={() => navigate(`/labs/${ready[Math.floor(Math.random() * ready.length)]!.id}`)}>Random lab</Button>
          <Button variant="secondary" disabled={paused || missed.length === 0} onClick={() => runSet(missed)}>Retry missed ({missed.length})</Button>
          <Button disabled={paused || ready.length === 0} onClick={() => runSet(ready)}>Practise {ready.length} lab{ready.length === 1 ? '' : 's'}</Button>
        </div>
      </div>
      {paused && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100"><span>Practice labs are paused while a mock exam with labs is running.</span><Link to={`/mock/${mock!.id}`} className="font-bold underline">Resume the mock exam</Link></div>}
      <Card className="flex flex-wrap gap-3 p-4">
        <input type="search" aria-label="Search labs" placeholder="Search labs" value={filters.search} onChange={set('search')} className={`${field} min-w-[180px] flex-1`} />
        <select aria-label="Exam" value={filters.exam} onChange={set('exam')} className={field}><option value="">All exams</option>{exams.map((exam) => <option key={exam} value={exam}>{examLabel(exam === 'example' ? null : exam)}</option>)}</select>
        <select aria-label="Domain" value={filters.domain} onChange={set('domain')} className={field}><option value="">All domains</option>{CCNA_DOMAINS.filter((domain) => labs.some((lab) => lab.domain === domain.key)).map((domain) => <option key={domain.key} value={domain.key}>{domain.label}</option>)}</select>
        <select aria-label="Topic" value={filters.tag} onChange={set('tag')} className={field}><option value="">All topics</option>{tags.map((tag) => <option key={tag}>{tag}</option>)}</select>
        <select aria-label="Status" value={filters.status} onChange={set('status')} className={field}><option value="">Any status</option>{Object.entries(STATUS).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}</select>
      </Card>
      {visible.length === 0 && <Card className="p-10 text-center text-slate-400">{labs.length === 0 ? 'No labs have been imported yet.' : 'No labs match these filters.'}</Card>}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{visible.map((lab) => (
        <li key={lab.id}><Card className="flex h-full flex-col p-5">
          <div className="flex items-center justify-between gap-2 text-xs"><span className="font-bold text-slate-400">{examLabel(lab.exam)}{lab.number ? ` · Q${lab.number}` : ''}</span><span className={`rounded-full border px-2.5 py-0.5 font-semibold ${lab.ready ? STATUS[lab.status].className : 'border-ink-500 text-slate-500'}`}>{lab.ready ? STATUS[lab.status].label : 'Unavailable'}</span></div>
          <h2 className="mt-3 font-bold text-white">{lab.title}</h2>
          <p className="mt-1 text-xs text-slate-500">{[lab.domainLabel, lab.estimatedMinutes && `about ${lab.estimatedMinutes} min`, lab.deviceCount > 0 && `${lab.deviceCount} devices`].filter(Boolean).join(' · ')}</p>
          {lab.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{lab.tags.map((tag) => <span key={tag} className="rounded bg-ink-700 px-2 py-0.5 text-xs text-slate-300">{tag}</span>)}</div>}
          <div className="mt-auto pt-4">
            {lab.ready
              ? <><dl className="grid grid-cols-3 gap-2 border-t border-ink-700 pt-3 text-xs"><div><dt className="text-slate-500">Best</dt><dd className="font-semibold text-slate-200">{percent(lab.bestFraction)}</dd></div><div><dt className="text-slate-500">Latest</dt><dd className="font-semibold text-slate-200">{percent(lab.latestFraction)}</dd></div><div><dt className="text-slate-500">Time spent</dt><dd className="font-semibold text-slate-200">{lab.attempts > 0 ? formatDuration(lab.timeSeconds) : '—'}</dd></div></dl>
                <Link to={`/labs/${lab.id}`} className="mt-3 inline-block text-sm font-semibold text-brand-400 hover:text-brand-300" aria-label={`Open ${lab.title}`}>{lab.status === 'IN_PROGRESS' ? 'Continue' : lab.attempts > 0 ? 'Practise again' : 'Start'} →</Link></>
              : <p className="border-t border-ink-700 pt-3 text-xs text-amber-200/80">{lab.unavailableReason}</p>}
          </div>
        </Card></li>
      ))}</ul>
    </div>
  );
}
