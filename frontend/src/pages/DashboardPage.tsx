import { Link } from 'react-router-dom';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { ExamHistoryTable } from '../components/ExamHistoryTable';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { examsApi } from '../api/exams';
import { mockExamsApi } from '../api/mockExams';
import { useAsync } from '../hooks/useAsync';

const actions = [
  { to: '/exam/setup', icon: '▶', title: 'Start Exam', description: 'Choose Jeremy days, question count, and randomization.' },
  { to: '/mock', icon: '⏱', title: 'CCNA Mock Exam', description: 'Timed, blueprint-weighted exam across all six CCNA domains.' },
  { to: '/labs', icon: '>_', title: 'Labs', description: 'Configure simulated routers and switches, graded task by task.' },
  { to: '/import', icon: '↑', title: 'Import Questions', description: 'Import a course CSV or a converted exam ZIP with images.' },
  { to: '/questions', icon: '☷', title: 'View All Questions', description: 'Browse questions by course day and topic.' },
  { to: '/statistics', icon: '↗', title: 'View Details', description: 'Track score history, accuracy, and exam volume.' },
];

export function DashboardPage() {
  const { data: attempts, loading, error, refetch } = useAsync(() => examsApi.listHistory(), []);
  const { data: activeAttempt } = useAsync(() => examsApi.getActive(), []);
  const { data: activeMock } = useAsync(() => mockExamsApi.active(), []);
  return (
    <div className="space-y-8">
      <section className="overflow-hidden rounded-3xl border border-ink-600 bg-gradient-to-br from-ink-850 via-ink-900 to-brand-950/40 p-7 sm:p-9">
        <div className="max-w-3xl"><p className="text-xs font-semibold uppercase tracking-[0.24em] text-brand-400">CCNA practice workspace</p><h1 className="mt-3 text-3xl font-medium tracking-display tracking-tight text-fg sm:text-4xl">Study by topic. Test under pressure. Learn from every miss.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">A personal exam simulator organized around Jeremy's IT Lab course days, with persistent history and server-side scoring.</p></div>
      </section>

      {activeAttempt && <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4"><div><p className="font-semibold text-amber-200">You have an exam in progress</p><p className="mt-1 text-sm text-amber-200">{activeAttempt.answeredCount} of {activeAttempt.totalQuestions} questions answered.</p></div><Link to={`/exam/${activeAttempt.id}`} className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-4 py-2 text-sm font-semibold text-amber-100 hover:bg-amber-400/20">Resume Exam →</Link></section>}

      {activeMock && <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4"><div><p className="font-semibold text-amber-200">CCNA mock exam in progress</p><p className="mt-1 text-sm text-amber-200">Question {activeMock.currentPosition} of {activeMock.totalQuestions}. The timer keeps running on the server.</p></div><Link to={`/mock/${activeMock.id}`} className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-4 py-2 text-sm font-semibold text-amber-100 hover:bg-amber-400/20">Resume Mock →</Link></section>}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{actions.map((action) => (
        <Link key={action.to} to={action.to} className="group"><Card className="h-full p-5 transition duration-200 group-hover:-translate-y-0.5 group-hover:border-brand-500/60"><div className="grid h-11 w-11 place-items-center rounded-xl border border-brand-500/20 bg-brand-500/10 text-lg font-medium tracking-display text-brand-400">{action.icon}</div><h2 className="mt-4 font-semibold text-fg">{action.title}</h2><p className="mt-1 text-sm leading-6 text-slate-500">{action.description}</p></Card></Link>
      ))}</section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-4"><div><h2 className="text-xl font-semibold text-fg">Exam History</h2><p className="mt-1 text-sm text-slate-500">Newest completed attempt first.</p></div><Link to="/statistics" className="text-sm font-semibold text-brand-400 hover:text-brand-300">Detailed statistics →</Link></div>
        <Card className="p-3 sm:p-5">{loading && <LoadingSpinner label="Loading exam history…" />}{error && <ErrorMessage message={error} onRetry={refetch} />}{attempts && <ExamHistoryTable attempts={attempts} />}</Card>
      </section>
    </div>
  );
}
