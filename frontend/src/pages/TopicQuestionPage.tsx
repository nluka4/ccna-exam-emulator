import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { BackButton } from '../components/BackButton';
import { Card } from '../components/Card';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { useAsync } from '../hooks/useAsync';
import { topicsApi } from '../api/topics';

export function TopicQuestionsPage() {
  const { topicId } = useParams<{ topicId: string }>();
  const [search, setSearch] = useState('');

  const { data: topic } = useAsync(() => topicsApi.getById(topicId!), [topicId]);
  const { data: questions, loading, error, refetch } = useAsync(() => topicsApi.getQuestions(topicId!), [topicId]);

  const filtered = questions?.filter((q) => q.questionText.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <BackButton to="/questions" />
      <div>
        <h1 className="text-2xl font-bold text-slate-100">
          {topic ? `Day ${topic.dayNumber} — ${topic.name}` : 'Loading…'}
        </h1>
        <p className="text-slate-400 mt-1">All questions in this topic, with answers and explanations.</p>
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search questions in this topic…"
        className="w-full bg-ink-800 border border-ink-500 rounded-lg px-4 py-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-brand-500"
      />

      {loading && <LoadingSpinner label="Loading questions…" />}
      {error && <ErrorMessage message={error} onRetry={refetch} />}

      {filtered && filtered.length === 0 && (
        <Card className="p-8 text-center text-slate-400">No questions match your search.</Card>
      )}

      <div className="space-y-4">
        {filtered?.map((q, idx) => {
          const correctOptions = q.options.filter((o) => o.isCorrect);
          return (
            <Card key={q.id} className="p-5">
              <div className="text-sm text-slate-500 mb-1">Question {idx + 1}</div>
              <div className="text-slate-100 font-medium">{q.questionText}</div>

              <ul className="mt-3 space-y-1.5">
                {q.options.map((o) => (
                  <li
                    key={o.id}
                    className={`text-sm px-3 py-1.5 rounded-lg border ${
                      o.isCorrect
                        ? 'border-brand-500/50 bg-brand-500/10 text-brand-200'
                        : 'border-ink-600 text-slate-300'
                    }`}
                  >
                    <span className="font-semibold mr-2">{o.label}.</span>
                    {o.text}
                    {o.isCorrect && <span className="ml-2 text-xs text-brand-400">✓ Correct</span>}
                  </li>
                ))}
              </ul>

              <div className="mt-3 text-sm">
                <span className="text-slate-500">Answer: </span>
                <span className="text-brand-300 font-medium">{correctOptions.map((o) => o.label).join(', ')}</span>
              </div>
              <div className="mt-2 text-sm">
                <span className="text-slate-500">Explanation: </span>
                <span className="text-slate-300">{q.explanation}</span>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}