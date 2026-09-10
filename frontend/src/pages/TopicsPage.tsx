import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { questionsApi } from '../api/questions';
import { ApiRequestError } from '../api/client';
import { Question, QuestionType } from '../types';
import { topicsApi } from '../api/topics';
import { useAsync } from '../hooks/useAsync';
import { BackButton } from '../components/BackButton';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { QuestionCard } from '../components/QuestionCard';

export function TopicsPage() {
  const { data: topics, loading, error, refetch } = useAsync(() => topicsApi.list(), []);
  const [search, setSearch] = useState('');
  const [questionType, setQuestionType] = useState<QuestionType | ''>('');
  const [dayMin, setDayMin] = useState('');
  const [dayMax, setDayMax] = useState('');
  const [results, setResults] = useState<Question[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  async function runSearch(event: FormEvent) {
    event.preventDefault(); setSearching(true); setSearchError(null);
    try {
      setResults(await questionsApi.list({
        search: search.trim() || undefined,
        questionType: questionType || undefined,
        dayMin: dayMin ? Number(dayMin) : undefined,
        dayMax: dayMax ? Number(dayMax) : undefined,
      }));
    } catch (err) { setSearchError(err instanceof ApiRequestError ? err.message : 'Search failed'); }
    finally { setSearching(false); }
  }
  function clearSearch() { setSearch(''); setQuestionType(''); setDayMin(''); setDayMax(''); setResults(null); setSearchError(null); }

  return (
    <div className="space-y-6">
      <BackButton to="/" />
      <div><p className="text-xs font-bold uppercase tracking-wider text-brand-400">Jeremy's IT Lab</p><h1 className="mt-1 text-3xl font-black text-white">All Questions</h1><p className="mt-2 text-sm text-slate-500">Each course day remains a separate data-driven topic.</p></div>
      <Card className="p-5"><form onSubmit={(event) => void runSearch(event)} className="grid gap-3 lg:grid-cols-[1fr_auto_auto_auto_auto]">
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search question text, topic, or day…" className="rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-white placeholder:text-slate-600" />
        <select value={questionType} onChange={(event) => setQuestionType(event.target.value as QuestionType | '')} className="rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-slate-200"><option value="">All types</option><option value="SINGLE_CHOICE">Single choice</option><option value="MULTIPLE_CHOICE">Multiple choice</option></select>
        <input value={dayMin} onChange={(event) => setDayMin(event.target.value)} type="number" min="1" placeholder="Day from" className="w-full rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-white lg:w-28" />
        <input value={dayMax} onChange={(event) => setDayMax(event.target.value)} type="number" min="1" placeholder="Day to" className="w-full rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-white lg:w-28" />
        <div className="flex gap-2"><Button type="submit" disabled={searching}>Search</Button><Button type="button" variant="ghost" onClick={clearSearch}>Clear</Button></div>
      </form></Card>
      {searchError && <ErrorMessage message={searchError} />}
      {searching && <LoadingSpinner label="Searching question bank…" />}
      {results !== null && !searching ? <section><div className="mb-3 flex items-center justify-between"><h2 className="font-bold text-white">Search Results</h2><span className="text-sm text-slate-500">{results.length} question(s)</span></div><div className="space-y-4">{results.map((question, index) => <QuestionCard key={question.id} question={question} number={index + 1} />)}{results.length === 0 && <Card className="p-8 text-center text-slate-500">No questions match these filters.</Card>}</div></section> : <section>{loading && <LoadingSpinner label="Loading topics…" />}{error && <ErrorMessage message={error} onRetry={refetch} />}{topics && <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{topics.map((topic) => <Link key={topic.id} to={`/questions/topic/${topic.id}`} className="group"><Card className="h-full p-5 transition group-hover:border-brand-500/50"><div className="flex items-start justify-between gap-3"><div><span className="text-xs font-bold uppercase tracking-wider text-brand-400">Day {topic.dayNumber}</span><h2 className="mt-2 font-bold text-white">{topic.name}</h2><p className="mt-2 text-xs text-slate-500">{topic.category ?? 'CCNA topic'}</p></div><span className="rounded-lg border border-ink-600 bg-ink-900 px-2.5 py-1 text-xs text-slate-400">{topic.questionCount} Q</span></div></Card></Link>)}</div>}</section>}
    </div>
  );
}
