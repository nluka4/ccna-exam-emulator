import { Link } from 'react-router-dom';
import { Card } from '../components/Card';
<<<<<<< HEAD
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { ExamHistoryTable } from '../components/ExamHistoryTable';
import { useAsync } from '../hooks/useAsync';
import { examsApi } from '../api/exams';

const actionCards = [
  { to: '/exam/setup', label: 'Start Exam', icon: '▶', description: 'Configure topics and begin a practice exam' },
  { to: '/import', label: 'Import Questions', icon: '⬆', description: 'Upload a CSV of CCNA questions' },
  { to: '/questions', label: 'View All Questions', icon: '☰', description: "Browse questions by Jeremy's IT Lab day" },
=======
import { ErrorMessage } from '../components/ErrorMessage';
import { ExamHistoryTable } from '../components/ExamHistoryTable';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { examsApi } from '../api/exams';
import { useAsync } from '../hooks/useAsync';

const actions = [
  { to: '/exam/setup', icon: '▶', title: 'Start Exam', description: 'Choose Jeremy days, question count, and randomization.' },
  { to: '/import', icon: '↑', title: 'Import Questions', description: 'Validate and import your own CSV question bank.' },
  { to: '/questions', icon: '☷', title: 'View All Questions', description: 'Browse questions by course day and topic.' },
  { to: '/statistics', icon: '↗', title: 'View Details', description: 'Track score history, accuracy, and exam volume.' },
>>>>>>> origin/main
];

export function DashboardPage() {
  const { data: attempts, loading, error, refetch } = useAsync(() => examsApi.listHistory(), []);
<<<<<<< HEAD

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
=======
  const { data: activeAttempt } = useAsync(() => examsApi.getActive(), []);
  return (
    <div className="space-y-8">
      <section className="overflow-hidden rounded-3xl border border-ink-600 bg-gradient-to-br from-ink-850 via-ink-900 to-brand-950/40 p-7 sm:p-9">
        <div className="max-w-3xl"><p className="text-xs font-bold uppercase tracking-[0.24em] text-brand-400">CCNA practice workspace</p><h1 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-4xl">Study by topic. Test under pressure. Learn from every miss.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">A personal exam simulator organized around Jeremy's IT Lab course days, with persistent history and server-side scoring.</p></div>
      </section>

      {activeAttempt && <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4"><div><p className="font-bold text-amber-200">You have an exam in progress</p><p className="mt-1 text-sm text-amber-100/60">{activeAttempt.questions.filter((question) => question.selectedOptionLabels.length > 0).length} of {activeAttempt.totalQuestions} questions answered.</p></div><Link to={`/exam/${activeAttempt.id}`} className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-4 py-2 text-sm font-bold text-amber-100 hover:bg-amber-400/20">Resume Exam →</Link></section>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{actions.map((action) => (
        <Link key={action.to} to={action.to} className="group"><Card className="h-full p-5 transition duration-200 group-hover:-translate-y-0.5 group-hover:border-brand-500/60"><div className="grid h-11 w-11 place-items-center rounded-xl border border-brand-500/20 bg-brand-500/10 text-lg font-black text-brand-400">{action.icon}</div><h2 className="mt-4 font-bold text-white">{action.title}</h2><p className="mt-1 text-sm leading-6 text-slate-500">{action.description}</p></Card></Link>
      ))}</section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-4"><div><h2 className="text-xl font-bold text-white">Exam History</h2><p className="mt-1 text-sm text-slate-500">Newest completed attempt first.</p></div><Link to="/statistics" className="text-sm font-semibold text-brand-400 hover:text-brand-300">Detailed statistics →</Link></div>
        <Card className="p-3 sm:p-5">{loading && <LoadingSpinner label="Loading exam history…" />}{error && <ErrorMessage message={error} onRetry={refetch} />}{attempts && <ExamHistoryTable attempts={attempts} />}</Card>
      </section>
    </div>
  );
}
>>>>>>> origin/main
