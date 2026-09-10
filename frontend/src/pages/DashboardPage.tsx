import { Link } from 'react-router-dom';
import { Card } from '../components/Card';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { ExamHistoryTable } from '../components/ExamHistoryTable';
import { useAsync } from '../hooks/useAsync';
import { examsApi } from '../api/exams';

const actionCards = [
  { to: '/exam/setup', label: 'Start Exam', icon: '▶', description: 'Configure topics and begin a practice exam' },
  { to: '/import', label: 'Import Questions', icon: '⬆', description: 'Upload a CSV of CCNA questions' },
  { to: '/questions', label: 'View All Questions', icon: '☰', description: "Browse questions by Jeremy's IT Lab day" },
];

export function DashboardPage() {
  const { data: attempts, loading, error, refetch } = useAsync(() => examsApi.listHistory(), []);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Dashboard</h1>
        <p className="text-slate-400 mt-1">Your personal CCNA practice exam hub.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {actionCards.map((c) => (
          <Link key={c.to} to={c.to}>
            <Card className="p-5 h-full hover:border-brand-500 transition-colors cursor-pointer">
              <div className="h-10 w-10 rounded-lg bg-brand-500/15 text-brand-400 flex items-center justify-center text-lg mb-3">
                {c.icon}
              </div>
              <div className="font-semibold text-slate-100">{c.label}</div>
              <div className="text-sm text-slate-400 mt-1">{c.description}</div>
            </Card>
          </Link>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-100">Exam History</h2>
        <Link to="/statistics" className="text-sm text-brand-400 hover:text-brand-300 underline">
          View Details
        </Link>
      </div>

      <Card className="p-5">
        {loading && <LoadingSpinner label="Loading exam history…" />}
        {error && <ErrorMessage message={error} onRetry={refetch} />}
        {attempts && <ExamHistoryTable attempts={attempts} />}
      </Card>
    </div>
  );
}