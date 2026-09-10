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
