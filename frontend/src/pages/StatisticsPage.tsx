<<<<<<< HEAD
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { BackButton } from '../components/BackButton';
import { Card } from '../components/Card';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { useAsync } from '../hooks/useAsync';
import { statisticsApi } from '../api/statistics';
import { formatDate } from '../utils/format';

export function StatisticsPage() {
  const { data: overview, loading: loadingOverview, error: overviewError } = useAsync(() => statisticsApi.overview(), []);
  const { data: history, loading: loadingHistory, error: historyError } = useAsync(() => statisticsApi.history(), []);

  const chartData = history?.map((h) => ({
    date: formatDate(h.date),
    correct: h.correctAnswers,
    incorrect: h.missedAnswers,
    percentage: h.percentage,
  }));

  return (
    <div className="space-y-6">
      <BackButton to="/" />
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Statistics</h1>
        <p className="text-slate-400 mt-1">Your performance across all exam attempts.</p>
      </div>

      {loadingOverview && <LoadingSpinner label="Loading overview…" />}
      {overviewError && <ErrorMessage message={overviewError} />}

      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <SummaryCard label="Total Exams" value={overview.totalExams} />
          <SummaryCard label="Average %" value={`${overview.averagePercentage}%`} />
          <SummaryCard label="Best Score" value={overview.bestScore} />
          <SummaryCard label="Questions Answered" value={overview.totalQuestionsAnswered} />
          <SummaryCard label="Overall Accuracy" value={`${overview.overallAccuracy}%`} />
        </div>
      )}

      <Card className="p-6">
        <h2 className="font-semibold text-slate-100 mb-4">Correct vs. Incorrect by Attempt</h2>
        {loadingHistory && <LoadingSpinner label="Loading history…" />}
        {historyError && <ErrorMessage message={historyError} />}
        {chartData && chartData.length === 0 && (
          <p className="text-slate-400 text-center py-8">No completed exams yet.</p>
        )}
        {chartData && chartData.length > 0 && (
          <ResponsiveContainer width="100%" height={340}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#232f4a" />
              <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip
                contentStyle={{ background: '#121a2b', border: '1px solid #31405f', borderRadius: 8, color: '#e2e8f0' }}
              />
              <Legend />
              <Bar dataKey="correct" stackId="a" fill="#22a968" name="Correct" radius={[0, 0, 0, 0]} />
              <Bar dataKey="incorrect" stackId="a" fill="#dc2626" name="Incorrect" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Card>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string | number }) {
  return (
    <Card className="p-4">
      <div className="text-xl font-bold text-slate-100">{value}</div>
      <div className="text-slate-500 text-xs mt-1">{label}</div>
    </Card>
  );
}
=======
import { statisticsApi } from '../api/statistics';
import { useAsync } from '../hooks/useAsync';
import { BackButton } from '../components/BackButton';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { StatisticsChart } from '../components/StatisticsChart';

export function StatisticsPage() {
  const overview = useAsync(() => statisticsApi.overview(), []);
  const history = useAsync(() => statisticsApi.history(), []);
  if (overview.loading || history.loading) return <LoadingSpinner label="Calculating statistics…" />;
  if (overview.error || history.error) return <ErrorMessage message={overview.error ?? history.error ?? 'Unable to load statistics'} />;
  if (!overview.data || !history.data) return null;
  const metrics = [
    ['Total exams', overview.data.totalExams],
    ['Average percentage', `${overview.data.averagePercentage}%`],
    ['Best score', `${overview.data.bestScore} / 1000`],
    ['Total questions answered', overview.data.totalQuestionsAnswered],
    ['Overall accuracy', `${overview.data.overallAccuracy}%`],
  ];
  return (
    <div className="space-y-6"><BackButton to="/" /><div><p className="text-xs font-bold uppercase tracking-wider text-brand-400">Performance</p><h1 className="mt-1 text-3xl font-black text-white">Statistics</h1><p className="mt-2 text-sm text-slate-500">Progress across completed practice exams.</p></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{metrics.map(([label, value]) => <Card key={String(label)} className="p-5"><div className="text-2xl font-black text-white">{value}</div><div className="mt-1 text-xs text-slate-500">{label}</div></Card>)}</div><Card className="p-5 sm:p-7"><h2 className="mb-6 text-lg font-bold text-white">Score & Answer History</h2><StatisticsChart history={history.data} /></Card></div>
  );
}
>>>>>>> origin/main
