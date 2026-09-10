import { useParams } from 'react-router-dom';
import { topicsApi } from '../api/topics';
import { useAsync } from '../hooks/useAsync';
import { BackButton } from '../components/BackButton';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { QuestionCard } from '../components/QuestionCard';

export function TopicQuestionsPage() {
  const { topicId } = useParams<{ topicId: string }>();
  const { data: topic, loading: topicLoading, error: topicError } = useAsync(() => topicsApi.getById(topicId!), [topicId]);
  const { data: questions, loading: questionsLoading, error: questionsError } = useAsync(() => topicsApi.getQuestions(topicId!), [topicId]);
  if (topicLoading || questionsLoading) return <LoadingSpinner label="Loading topic questions…" />;
  if (topicError || questionsError) return <ErrorMessage message={topicError ?? questionsError ?? 'Unable to load topic'} />;
  if (!topic || !questions) return null;
  return (
    <div className="space-y-6"><BackButton to="/questions" /><div><p className="text-xs font-bold uppercase tracking-wider text-brand-400">Day {topic.dayNumber}</p><h1 className="mt-1 text-3xl font-black text-white">{topic.name}</h1><p className="mt-2 text-sm text-slate-500">{questions.length} imported question(s)</p></div><div className="space-y-4">{questions.map((question, index) => <QuestionCard key={question.id} question={question} number={index + 1} />)}{questions.length === 0 && <Card className="p-10 text-center text-slate-500">No questions have been imported for this day yet.</Card>}</div></div>
  );
}
