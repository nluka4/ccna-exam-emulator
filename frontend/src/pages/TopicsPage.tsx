import { Link } from 'react-router-dom';
import { useState } from 'react';
import { BackButton } from '../components/BackButton';
import { Card } from '../components/Card';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { useAsync } from '../hooks/useAsync';
import { topicsApi } from '../api/topics';
import { questionsApi } from '../api/questions';

export function TopicsPage() {
  const { data: topics, loading, error, refetch } = useAsync(() => topicsApi.list(), []);
  const [search, setSearch] = useState('');
  const { data: searchResults, loading: searching } = useAsync(
    () => (search.trim() ? questionsApi.list({ search: search.trim() }) : Promise.resolve([])),
    [search]
  );

  return (
    <div className="space-y-6">
      <BackButton to="/" />
      <div>
        <h1 className="text-2xl font-bold text-slate-100">View All Questions</h1>
        <p className="text-slate-400 mt-1">Browse imported questions organized by day/topic.</p>
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search all questions by text or topic…"
        className="w-full bg-ink-800 border border-ink-500 rounded-lg px-4 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-brand-500"
      />

      {search.trim() && (
        <Card className="p-4">
          {searching && <LoadingSpinner label="Searching…" />}
          {searchResults && searchResults.length === 0 && !searching && (
            <p className="text-slate-400 text-sm">No questions match "{search}".</p>
          )}
          {searchResults && searchResults.length > 0 && (
            <ul className="divide-y divide-ink-700">
              {searchResults.map((q) => (
                <li key={q.id} className="py-2.5">
                  <Link to={`/questions/topic/${q.topicId}`} className="hover:text-brand-300">
                    <div className="text-xs text-slate-500 mb-0.5">
                      Day {q.dayNumber} — {q.topicName}
                    </div>
                    <div className="text-slate-200 text-sm">{q.questionText}</div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {loading && <LoadingSpinner label="Loading topics…" />}
      {error && <ErrorMessage message={error} onRetry={refetch} />}

      {topics && topics.length === 0 && (
        <Card className="p-8 text-center text-slate-400">
          No topics yet. <Link to="/import" className="text-brand-400 underline">Import some questions</Link> to get started.
        </Card>
      )}

      {topics && topics.length > 0 && (
        <Card className="divide-y divide-ink-700">
          {topics.map((t) => (
            <Link
              key={t.id}
              to={`/questions/topic/${t.id}`}
              className="flex items-center justify-between px-5 py-4 hover:bg-ink-700/40 transition-colors"
            >
              <div className="flex items-center gap-4">
                <span className="text-brand-400 font-semibold text-sm w-16 shrink-0">Day {t.dayNumber}</span>
                <span className="text-slate-100">{t.name}</span>
              </div>
              <span className="text-slate-500 text-sm">{t.questionCount} question{t.questionCount === 1 ? '' : 's'}</span>
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}