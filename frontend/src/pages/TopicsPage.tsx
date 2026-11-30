import { FormEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { questionsApi, QuestionFilters } from '../api/questions';
import { ApiRequestError } from '../api/client';
import { CcnaDomain, Question, QuestionType } from '../types';
import { topicsApi } from '../api/topics';
import { useAsync } from '../hooks/useAsync';
import { BackButton } from '../components/BackButton';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { QuestionCard } from '../components/QuestionCard';
import { CCNA_DOMAINS, domainLabel, INELIGIBLE_REASON_LABELS, QUESTION_TYPE_LABELS } from '../utils/ccna';

const FILTER_KEYS = ['search', 'questionType', 'dayMin', 'dayMax', 'domain', 'sourceExam', 'origin', 'hasReviewFlags', 'mockEligible', 'ineligibleReason'] as const;
type FilterKey = (typeof FILTER_KEYS)[number];
type FilterState = Record<FilterKey, string>;

const selectClass = 'rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-slate-200';

function filtersFromParams(params: URLSearchParams): FilterState {
  return Object.fromEntries(FILTER_KEYS.map((key) => [key, params.get(key) ?? ''])) as FilterState;
}

function toApiFilters(state: FilterState): QuestionFilters {
  return {
    search: state.search.trim() || undefined,
    questionType: (state.questionType || undefined) as QuestionType | undefined,
    dayMin: state.dayMin ? Number(state.dayMin) : undefined,
    dayMax: state.dayMax ? Number(state.dayMax) : undefined,
    domain: (state.domain || undefined) as CcnaDomain | 'UNASSIGNED' | undefined,
    sourceExam: state.sourceExam || undefined,
    origin: (state.origin || undefined) as 'IMPORTED' | 'COURSE' | undefined,
    hasReviewFlags: state.hasReviewFlags ? state.hasReviewFlags === 'true' : undefined,
    mockEligible: state.mockEligible ? state.mockEligible === 'true' : undefined,
    ineligibleReason: state.ineligibleReason || undefined,
  };
}

export function TopicsPage() {
  const [params, setParams] = useSearchParams();
  const { data: topics, loading, error, refetch } = useAsync(() => topicsApi.list(), []);
  const summary = useAsync(() => questionsApi.summary(), []);
  const [sorting, setSorting] = useState(false);
  const [sortMessage, setSortMessage] = useState<string | null>(null);
  async function sortIntoDays() {
    setSorting(true); setSortMessage(null);
    try {
      const result = await questionsApi.assignTopics();
      setSortMessage(`Sorted ${result.assigned} question(s) into course days${result.unmatched ? `; ${result.unmatched} could not be matched and need a day set by hand` : ''}.`);
      await Promise.all([summary.refetch(), refetch()]);
    } catch (err) {
      setSortMessage(err instanceof ApiRequestError ? err.message : 'Sorting failed');
    } finally {
      setSorting(false);
    }
  }
  const [filters, setFilters] = useState<FilterState>(() => filtersFromParams(params));
  const [results, setResults] = useState<Question[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const active = FILTER_KEYS.some((key) => params.get(key));

  useEffect(() => {
    const state = filtersFromParams(params);
    setFilters(state);
    if (!FILTER_KEYS.some((key) => state[key])) { setResults(null); return; }
    let cancelled = false;
    setSearching(true); setSearchError(null);
    questionsApi.list(toApiFilters(state))
      .then((data) => { if (!cancelled) setResults(data); })
      .catch((err) => { if (!cancelled) setSearchError(err instanceof ApiRequestError ? err.message : 'Search failed'); })
      .finally(() => { if (!cancelled) setSearching(false); });
    return () => { cancelled = true; };
  }, [params]);

  function apply(next: Partial<FilterState>) {
    const state = { ...filters, ...next };
    const query = new URLSearchParams();
    for (const key of FILTER_KEYS) if (state[key]) query.set(key, state[key]);
    setParams(query);
  }
  function runSearch(event: FormEvent) { event.preventDefault(); apply({}); }
  function clearSearch() { setParams(new URLSearchParams()); }
  function set(key: FilterKey, value: string) { setFilters((current) => ({ ...current, [key]: value })); }
  function replaceQuestion(updated: Question) {
    setResults((current) => current?.map((question) => question.id === updated.id ? updated : question) ?? null);
    summary.refetch();
  }

  const sourceExams = summary.data?.sourceExams ?? [];
  return (
    <div className="space-y-6">
      <BackButton to="/" />
      <div><p className="text-xs font-bold uppercase tracking-wider text-brand-400">Question bank</p><h1 className="mt-1 text-3xl font-black text-white">All Questions</h1><p className="mt-2 text-sm text-slate-500">Course questions are grouped by Jeremy's IT Lab day; imported exam questions can be filtered by CCNA domain, source exam, type, OCR warnings and mock eligibility.</p></div>

      {summary.data && summary.data.imported > 0 && <Card className="p-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-bold text-white">Imported exams</h2><p className="mt-1 text-xs text-slate-500">{summary.data.imported} imported · {summary.data.mockEligible} mock-eligible in total · {summary.data.withWarnings} with unresolved OCR warnings</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => apply({ ...emptyFilters(), hasReviewFlags: 'true' })} className="rounded-lg border border-amber-600/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200">OCR warnings ({summary.data.withWarnings})</button><button type="button" onClick={() => apply({ ...emptyFilters(), domain: 'UNASSIGNED' })} className="rounded-lg border border-ink-600 px-3 py-1.5 text-xs font-semibold text-slate-300">Unassigned domain ({summary.data.byDomain.UNASSIGNED ?? 0})</button>{summary.data.importedWithoutTopic > 0 && <button type="button" disabled={sorting} onClick={() => void sortIntoDays()} className="rounded-lg border border-brand-600/50 bg-brand-500/10 px-3 py-1.5 text-xs font-semibold text-brand-200 disabled:opacity-50">{sorting ? 'Sorting…' : `Sort ${summary.data.importedWithoutTopic} into course days`}</button>}</div></div>
        {sortMessage && <p className="mt-2 text-xs text-brand-300">{sortMessage}</p>}
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">{sourceExams.map((exam) => <button key={exam.exam} type="button" onClick={() => apply({ ...emptyFilters(), sourceExam: exam.exam })} className="rounded-xl border border-ink-600 bg-ink-900/40 p-3 text-left transition hover:border-brand-500/50"><div className="font-semibold text-white">{exam.exam}</div><div className="mt-1 text-xs text-slate-500">{exam.total} questions · {exam.mockEligible} mock-eligible</div>{exam.withWarnings > 0 && <div className="mt-1 text-xs text-amber-300/80">{exam.withWarnings} with OCR warnings</div>}</button>)}</div>
        {Object.keys(summary.data.ineligibleByReason).length > 0 && <div className="mt-4 flex flex-wrap gap-2">{Object.entries(summary.data.ineligibleByReason).sort((a, b) => b[1] - a[1]).map(([code, count]) => <button key={code} type="button" onClick={() => apply({ ...emptyFilters(), ineligibleReason: code })} className="rounded-full border border-ink-600 px-3 py-1 text-xs text-slate-400 hover:border-ink-500">{INELIGIBLE_REASON_LABELS[code] ?? code}: {count}</button>)}</div>}
      </Card>}

      <Card className="p-5"><form onSubmit={runSearch} className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-[1fr_auto_auto]">
          <input value={filters.search} onChange={(event) => set('search', event.target.value)} placeholder="Search question text, commands, ID, topic, or day…" className="rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-white placeholder:text-slate-600" />
          <input value={filters.dayMin} onChange={(event) => set('dayMin', event.target.value)} type="number" min="1" placeholder="Day from" className="w-full rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-white lg:w-28" />
          <input value={filters.dayMax} onChange={(event) => set('dayMax', event.target.value)} type="number" min="1" placeholder="Day to" className="w-full rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-white lg:w-28" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <select aria-label="Question type" value={filters.questionType} onChange={(event) => set('questionType', event.target.value)} className={selectClass}><option value="">All types</option>{Object.entries(QUESTION_TYPE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
          <select aria-label="Domain" value={filters.domain} onChange={(event) => set('domain', event.target.value)} className={selectClass}><option value="">All domains</option>{CCNA_DOMAINS.map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}<option value="UNASSIGNED">Unassigned</option></select>
          <select aria-label="Source exam" value={filters.sourceExam} onChange={(event) => set('sourceExam', event.target.value)} className={selectClass}><option value="">All sources</option>{sourceExams.map((exam) => <option key={exam.exam} value={exam.exam}>{exam.exam}</option>)}</select>
          <select aria-label="Origin" value={filters.origin} onChange={(event) => set('origin', event.target.value)} className={selectClass}><option value="">Course + imported</option><option value="COURSE">Course days only</option><option value="IMPORTED">Imported exams only</option></select>
          <select aria-label="OCR warnings" value={filters.hasReviewFlags} onChange={(event) => set('hasReviewFlags', event.target.value)} className={selectClass}><option value="">Any OCR state</option><option value="true">Unresolved OCR warnings</option><option value="false">No open warnings</option></select>
          <select aria-label="Mock eligibility" value={filters.mockEligible} onChange={(event) => set('mockEligible', event.target.value)} className={selectClass}><option value="">Any mock eligibility</option><option value="true">Mock-eligible</option><option value="false">Not mock-eligible</option></select>
        </div>
        <div className="flex gap-2"><Button type="submit" disabled={searching}>Search</Button><Button type="button" variant="ghost" onClick={clearSearch}>Clear</Button>{filters.ineligibleReason && <span className="self-center text-xs text-slate-500">Reason filter: {INELIGIBLE_REASON_LABELS[filters.ineligibleReason] ?? filters.ineligibleReason}</span>}</div>
      </form></Card>

      {searchError && <ErrorMessage message={searchError} />}
      {searching && <LoadingSpinner label="Searching question bank…" />}
      {active && results !== null && !searching ? <section><div className="mb-3 flex items-center justify-between"><h2 className="font-bold text-white">Search Results</h2><span className="text-sm text-slate-500">{results.length} question(s)</span></div><div className="space-y-4">{results.map((question, index) => <QuestionCard key={question.id} question={question} number={index + 1} onUpdated={replaceQuestion} />)}{results.length === 0 && <Card className="p-8 text-center text-slate-500">No questions match these filters.</Card>}</div></section> : !active && <section>
        {summary.data && <p className="mb-3 text-xs text-slate-500">Domains: {CCNA_DOMAINS.map((entry) => `${domainLabel(entry.key)} ${summary.data?.byDomain[entry.key] ?? 0}`).join(' · ')}</p>}
        {loading && <LoadingSpinner label="Loading topics…" />}{error && <ErrorMessage message={error} onRetry={refetch} />}{topics && <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{topics.map((topic) => <Link key={topic.id} to={`/questions/topic/${topic.id}`} className="group"><Card className="h-full p-5 transition group-hover:border-brand-500/50"><div className="flex items-start justify-between gap-3"><div><span className="text-xs font-bold uppercase tracking-wider text-brand-400">Day {topic.dayNumber}</span><h2 className="mt-2 font-bold text-white">{topic.name}</h2><p className="mt-2 text-xs text-slate-500">{topic.category ?? 'CCNA topic'}</p></div><span className="rounded-lg border border-ink-600 bg-ink-900 px-2.5 py-1 text-xs text-slate-400">{topic.questionCount} Q</span></div></Card></Link>)}</div>}
      </section>}
    </div>
  );
}

function emptyFilters(): FilterState {
  return Object.fromEntries(FILTER_KEYS.map((key) => [key, ''])) as FilterState;
}
