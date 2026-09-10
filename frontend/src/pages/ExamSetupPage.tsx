import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
<<<<<<< HEAD
import { BackButton } from '../components/BackButton';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { useAsync } from '../hooks/useAsync';
import { topicsApi } from '../api/topics';
import { examsApi } from '../api/exams';
import { ApiRequestError } from '../api/client';

const COUNT_OPTIONS: (number | 'ALL')[] = [10, 25, 50, 100, 'ALL'];
=======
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
>>>>>>> origin/main

export function ExamSetupPage() {
  const navigate = useNavigate();
  const { data: topics, loading, error } = useAsync(() => topicsApi.list(), []);
  const [selected, setSelected] = useState<Set<string>>(new Set());
<<<<<<< HEAD
  const [questionCount, setQuestionCount] = useState<number | 'ALL'>(25);
=======
  const [questionCount, setQuestionCount] = useState<number | 'ALL'>('ALL');
>>>>>>> origin/main
  const [randomizeQuestions, setRandomizeQuestions] = useState(true);
  const [randomizeAnswers, setRandomizeAnswers] = useState(true);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

<<<<<<< HEAD
  const availableForSelected = topics
    ? topics.filter((t) => selected.has(t.id)).reduce((sum, t) => sum + t.questionCount, 0)
    : 0;

  function toggleTopic(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAll() {
    if (!topics) return;
    setSelected(new Set(topics.map((t) => t.id)));
  }

  function clearAll() {
    setSelected(new Set());
  }

  async function handleStart() {
    if (selected.size === 0) {
      setStartError('Select at least one topic before starting.');
      return;
    }
    setStarting(true);
    setStartError(null);
    try {
      const attempt = await examsApi.start({
        topicIds: Array.from(selected),
        questionCount,
        randomizeQuestions,
        randomizeAnswers,
      });
      navigate(`/exam/${attempt.id}`);
    } catch (err) {
      setStartError(err instanceof ApiRequestError ? err.message : 'Could not start exam');
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <BackButton to="/" />
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Start Exam</h1>
        <p className="text-slate-400 mt-1">Choose topics and exam settings.</p>
      </div>

      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-100">Topics</h2>
          <div className="flex gap-2 text-sm">
            <button onClick={selectAll} className="text-brand-400 hover:text-brand-300 underline">
              Select All
            </button>
            <span className="text-slate-600">|</span>
            <button onClick={clearAll} className="text-brand-400 hover:text-brand-300 underline">
              Clear All
            </button>
          </div>
        </div>

        {loading && <LoadingSpinner label="Loading topics…" />}
        {error && <ErrorMessage message={error} />}

        {topics && (
          <div className="max-h-72 overflow-y-auto border border-ink-600 rounded-lg divide-y divide-ink-700">
            {topics.map((t) => (
              <label key={t.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-ink-700/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selected.has(t.id)}
                  onChange={() => toggleTopic(t.id)}
                  className="h-4 w-4 accent-brand-500"
                />
                <span className="text-sm text-slate-500 w-16 shrink-0">Day {t.dayNumber}</span>
                <span className="text-slate-200 text-sm flex-1">{t.name}</span>
                <span className="text-slate-500 text-xs">{t.questionCount} q</span>
              </label>
            ))}
          </div>
        )}

        {selected.size > 0 && (
          <p className="text-sm text-slate-400">
            {selected.size} topic{selected.size === 1 ? '' : 's'} selected — {availableForSelected} question
            {availableForSelected === 1 ? '' : 's'} available
          </p>
        )}
      </Card>

      <Card className="p-6 space-y-4">
        <h2 className="font-semibold text-slate-100">Number of Questions</h2>
        <div className="flex flex-wrap gap-2">
          {COUNT_OPTIONS.map((opt) => (
            <button
              key={opt}
              onClick={() => setQuestionCount(opt)}
              className={`px-4 py-2 rounded-lg text-sm border transition-colors ${
                questionCount === opt
                  ? 'bg-brand-500 border-brand-500 text-ink-900 font-semibold'
                  : 'border-ink-500 text-slate-300 hover:bg-ink-700'
              }`}
            >
              {opt === 'ALL' ? 'All available' : opt}
            </button>
          ))}
        </div>

        <div className="space-y-3 pt-2">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={randomizeQuestions}
              onChange={(e) => setRandomizeQuestions(e.target.checked)}
              className="h-4 w-4 accent-brand-500"
            />
            <span className="text-slate-300 text-sm">Randomize question order</span>
          </label>
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={randomizeAnswers}
              onChange={(e) => setRandomizeAnswers(e.target.checked)}
              className="h-4 w-4 accent-brand-500"
            />
            <span className="text-slate-300 text-sm">Randomize answer order</span>
          </label>
        </div>
      </Card>

      {startError && <ErrorMessage message={startError} />}

      <Button onClick={handleStart} disabled={starting} className="w-full py-3 text-base">
        {starting ? 'Starting…' : 'Start Exam'}
      </Button>
    </div>
  );
}
=======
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
>>>>>>> origin/main
