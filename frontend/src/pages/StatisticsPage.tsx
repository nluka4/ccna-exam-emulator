import { useSearchParams } from 'react-router-dom';
import { statisticsApi } from '../api/statistics';
import { useAsync } from '../hooks/useAsync';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { FilterTabs } from '../components/FilterTabs';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { StatisticsChart } from '../components/StatisticsChart';
import { EXAM_FILTERS, ExamFilter, examFilterFrom } from '../utils/examFilter';

const SUBJECT: Record<ExamFilter, string> = { ALL: 'all completed exams', MOCK: 'completed CCNA mock exams', PRACTICE: 'completed practice exams' };

export function StatisticsPage() {
  const [params, setParams] = useSearchParams();
  const filter = examFilterFrom(params.get('type'));
  const mode = filter === 'ALL' ? undefined : filter;
  // One request pair, so the numbers and the charts always describe the same exams.
  const { data, loading, error, refetch } = useAsync(async () => {
    const [overview, history] = await Promise.all([statisticsApi.overview(mode), statisticsApi.history(mode)]);
    return { overview, history };
  }, [mode]);

  const metrics = data && [
    ['Exams', data.overview.totalExams],
    ['Average', `${data.overview.averagePercentage}%`],
    ['Best score', data.overview.bestScore],
    ['Questions', data.overview.totalQuestionsAnswered],
    ['Accuracy', `${data.overview.overallAccuracy}%`],
  ];
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div><h1 className="page-title">Statistics</h1><p className="mt-3 text-slate-400">Results from {SUBJECT[filter]}.</p></div>
        <FilterTabs label="Show statistics for" options={EXAM_FILTERS} value={filter} onChange={(next) => setParams(next === 'ALL' ? {} : { type: next.toLowerCase() }, { replace: true })} />
      </div>
      {error && <ErrorMessage message={error} onRetry={refetch} />}
      {!data && loading && <LoadingSpinner label="Calculating statistics…" />}
      {data && metrics && !error && <div aria-busy={loading} className={`space-y-6 transition-opacity ${loading ? 'opacity-50' : ''}`}>
        <Card><dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">{metrics.map(([label, value]) => <div key={label} className="flex flex-col-reverse justify-end border-b border-r border-ink-700 p-5 lg:border-b-0 lg:last:border-r-0"><dd className="mt-1 text-[32px] font-medium leading-tight tracking-display text-fg">{value}</dd><dt className="order-last text-sm text-slate-500">{label}</dt></div>)}</dl></Card>
        <StatisticsChart history={data.history} />
      </div>}
    </div>
  );
}
