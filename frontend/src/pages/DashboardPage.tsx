import { useState } from 'react';
import { Link } from 'react-router-dom';
import { buttonClass } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { ExamHistoryTable } from '../components/ExamHistoryTable';
import { FilterTabs } from '../components/FilterTabs';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ModeBadge } from '../components/StatusBadge';
import { examsApi } from '../api/exams';
import { mockExamsApi } from '../api/mockExams';
import { useAsync } from '../hooks/useAsync';
import { ExamHistoryItem } from '../types';
import { byExamFilter, EXAM_FILTERS, ExamFilter } from '../utils/examFilter';
import { formatPercentage, formatShortDate } from '../utils/format';

const sections = [
  { to: '/labs', title: 'Labs', description: 'Configure simulated routers and switches, graded task by task.' },
  { to: '/questions', title: 'Question bank', description: 'Browse and correct questions by course day, domain or source exam.' },
  { to: '/statistics', title: 'Statistics', description: 'Follow your scores over time, for mock exams and practice separately.' },
  { to: '/import', title: 'Import', description: 'Add a course CSV or a converted exam ZIP with its pictures.' },
];

export function DashboardPage() {
  const { data: attempts, loading, error, refetch } = useAsync(() => examsApi.listHistory(), []);
  const { data: activeAttempt } = useAsync(() => examsApi.getActive(), []);
  const { data: activeMock } = useAsync(() => mockExamsApi.active(), []);
  const [filter, setFilter] = useState<ExamFilter>('ALL');
  return (
    <div className="space-y-12 lg:space-y-16">
      {(activeAttempt || activeMock) && <div className="space-y-3">
        {activeMock && <Resume title="CCNA mock exam in progress" text={`Question ${activeMock.currentPosition} of ${activeMock.totalQuestions}. The timer keeps running on the server.`} to={`/mock/${activeMock.id}`} />}
        {activeAttempt && <Resume title="Practice exam in progress" text={`${activeAttempt.answeredCount} of ${activeAttempt.totalQuestions} questions answered.`} to={`/exam/${activeAttempt.id}`} />}
      </div>}

      <section className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:gap-20 lg:py-8">
        <div>
          <h1 className="max-w-[11ch] text-[42px] font-medium leading-[1.02] tracking-display text-fg sm:text-[64px]">Get ready for the CCNA</h1>
          <p className="mt-6 max-w-[46ch] text-lg leading-7 text-slate-400">Timed mock exams, hands-on labs and practice by course day. Every miss comes back with its explanation.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/mock" className={`${buttonClass()} h-12 px-6 text-base`}>Start a mock exam</Link>
            <Link to="/exam/setup" className={`${buttonClass('ghost')} h-12 px-6 text-base`}>Practise by topic</Link>
          </div>
        </div>
        <LatestResults attempts={attempts} />
      </section>

      <nav aria-label="Sections" className="grid border-t border-ink-600 sm:grid-cols-2 lg:grid-cols-4">{sections.map((section) => (
        <Link key={section.to} to={section.to} className="group border-b border-ink-700 py-6 pr-6 transition sm:odd:border-r sm:even:pl-6 lg:border-b-0 lg:border-r lg:pl-6 lg:first:pl-0 lg:last:border-r-0">
          <h2 className="text-xl font-medium tracking-tight text-fg group-hover:text-brand-400">{section.title} <span aria-hidden className="inline-block transition group-hover:translate-x-1">→</span></h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">{section.description}</p>
        </Link>
      ))}</nav>

      <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><h2 className="text-3xl font-medium tracking-display text-fg">Exam history</h2><FilterTabs label="Show exams" options={EXAM_FILTERS} value={filter} onChange={setFilter} /></div>
        <Card className="p-2 sm:p-4">{loading && <LoadingSpinner label="Loading exam history…" />}{error && <ErrorMessage message={error} onRetry={refetch} />}{attempts && <ExamHistoryTable attempts={byExamFilter(attempts, filter)} />}</Card>
      </section>
    </div>
  );
}

function Resume({ title, text, to }: { title: string; text: string; to: string }) {
  return <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4"><div><p className="font-medium text-amber-200">{title}</p><p className="mt-1 text-sm text-amber-200">{text}</p></div><Link to={to} className={buttonClass()}>Resume</Link></section>;
}

function LatestResults({ attempts }: { attempts: ExamHistoryItem[] | null }) {
  const latest = attempts?.slice(0, 5) ?? [];
  const best = attempts?.reduce((top, attempt) => Math.max(top, attempt.score ?? 0), 0) ?? 0;
  return (
    <Card className="p-6 shadow-panel">
      <p className="text-sm text-slate-500">Best score</p>
      <p className="mt-1 text-[40px] font-medium leading-none tracking-display text-fg">{latest.length > 0 ? best : '—'}<span className="ml-2 text-base tracking-normal text-slate-500">of 1000</span></p>
      {attempts && latest.length === 0 && <p className="mt-5 border-t border-ink-700 pt-4 text-sm text-slate-400">Your results appear here after the first exam.</p>}
      {latest.length > 0 && <ul className="mt-5">{latest.map((attempt) => (
        <li key={attempt.id} className="border-t border-ink-700"><Link to={`/history/${attempt.id}`} className="flex items-center gap-3 py-3 text-sm text-slate-200 hover:text-brand-400"><span className="flex-1">{formatShortDate(attempt.completedAt)}, {attempt.totalQuestions} questions</span><ModeBadge mode={attempt.mode} /><span className={`w-16 text-right font-mono ${attempt.passed ? 'text-ok-300' : 'text-slate-300'}`}>{formatPercentage(attempt.percentage === null ? null : Math.round(attempt.percentage))}</span></Link></li>
      ))}</ul>}
    </Card>
  );
}
