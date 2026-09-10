import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { examsApi } from '../api/exams';
import { topicsApi } from '../api/topics';
import { ApiRequestError } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { BackButton } from '../components/BackButton';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { TopicSelector } from '../components/TopicSelector';

const counts: Array<number | 'ALL'> = [10, 25, 50, 100, 'ALL'];

export function ExamSetupPage() {
  const navigate = useNavigate();
  const { data: topics, loading, error } = useAsync(() => topicsApi.list(), []);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [questionCount, setQuestionCount] = useState<number | 'ALL'>('ALL');
  const [randomizeQuestions, setRandomizeQuestions] = useState(true);
  const [randomizeAnswers, setRandomizeAnswers] = useState(true);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const available = topics?.filter((topic) => selected.has(topic.id)).reduce((sum, topic) => sum + topic.questionCount, 0) ?? 0;
  const requestedTooMany = questionCount !== 'ALL' && questionCount > available;
  function toggle(id: string) { setSelected((current) => { const next = new Set(current); next.has(id) ? next.delete(id) : next.add(id); return next; }); }
  async function start() {
    if (selected.size === 0) return setStartError('Select at least one topic.');
    if (available === 0) return setStartError('The selected topics contain zero questions. Import questions or select another topic.');
    if (requestedTooMany) return setStartError(`Only ${available} question(s) are available for the selected topics.`);
    setStarting(true); setStartError(null);
    try { const attempt = await examsApi.start({ topicIds: [...selected], questionCount, randomizeQuestions, randomizeAnswers }); navigate(`/exam/${attempt.id}`); }
    catch (err) { setStartError(err instanceof ApiRequestError ? err.message : 'Unable to start the exam'); }
    finally { setStarting(false); }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6"><BackButton to="/" /><div><p className="text-xs font-bold uppercase tracking-wider text-brand-400">Exam engine</p><h1 className="mt-1 text-3xl font-black text-white">Configure Practice Exam</h1><p className="mt-2 text-sm text-slate-500">Choose one, multiple, or all course days. Correct answers remain server-side until the exam is finished.</p></div>
      <Card className="p-6">{loading && <LoadingSpinner label="Loading topics…" />}{error && <ErrorMessage message={error} />}{topics && <TopicSelector topics={topics} selected={selected} onToggle={toggle} onSelectAll={() => setSelected(new Set(topics.map((topic) => topic.id)))} onClearAll={() => setSelected(new Set())} />}</Card>
      <Card className="p-6"><h2 className="font-bold text-white">Exam Settings</h2><div className="mt-5 grid gap-6 md:grid-cols-2"><div><label className="text-sm font-semibold text-slate-300">Number of questions</label><div className="mt-2 flex flex-wrap gap-2">{counts.map((count) => <button key={String(count)} type="button" onClick={() => setQuestionCount(count)} className={`rounded-lg border px-3 py-2 text-sm font-semibold ${questionCount === count ? 'border-brand-400 bg-brand-500/15 text-brand-300' : 'border-ink-600 bg-ink-900/40 text-slate-400 hover:border-ink-500'}`}>{count === 'ALL' ? 'All available' : count}</button>)}</div><p className={`mt-2 text-xs ${requestedTooMany ? 'text-amber-300' : 'text-slate-500'}`}>{selected.size === 0 ? 'Select topics to see availability.' : `${available} question(s) available in selected topics.`}</p></div><div className="space-y-3"><Toggle label="Randomize question order" checked={randomizeQuestions} onChange={setRandomizeQuestions} /><Toggle label="Randomize answer order" checked={randomizeAnswers} onChange={setRandomizeAnswers} /></div></div>
      {startError && <div className="mt-5"><ErrorMessage message={startError} /></div>}<div className="mt-6 flex justify-end"><Button onClick={() => void start()} disabled={starting || loading}>{starting ? 'Starting…' : 'Start Exam'}</Button></div></Card>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-ink-600 bg-ink-900/40 px-4 py-3"><span className="text-sm text-slate-300">{label}</span><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 accent-brand-500" /></label>;
}
