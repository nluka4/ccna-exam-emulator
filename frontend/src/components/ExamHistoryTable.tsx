import { Link } from 'react-router-dom';
import { ExamHistoryItem } from '../types';
import { formatDate, formatPercentage } from '../utils/format';
import { StatusBadge } from './StatusBadge';

export function ExamHistoryTable({ attempts }: { attempts: ExamHistoryItem[] }) {
  if (attempts.length === 0) return <p className="py-10 text-center text-slate-500">No completed exams yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-[920px] w-full text-sm">
        <thead><tr className="border-b border-ink-600 text-left text-slate-400">
          {['Date', 'Type', 'Questions', 'Correct Answers', 'Missed Answers', 'Percentage', 'Status', 'Practice Score', 'Details'].map((title) => <th key={title} className="px-3 py-3 font-medium">{title}</th>)}
        </tr></thead>
        <tbody>{attempts.map((attempt) => (
          <tr key={attempt.id} className="border-b border-ink-700/80 transition hover:bg-ink-700/35">
            <td className="px-3 py-3 text-slate-200">{formatDate(attempt.completedAt)}</td>
            <td className="px-3 py-3">{attempt.mode === 'MOCK' ? <span className="rounded-full border border-brand-500/40 bg-brand-500/10 px-2.5 py-1 text-xs font-semibold text-brand-300">CCNA Mock</span> : <span className="text-xs text-slate-400">Practice</span>}</td>
            <td className="px-3 py-3">{attempt.totalQuestions}{(attempt.labCount ?? 0) > 0 && <span className="ml-1.5 text-xs text-slate-500">incl. {attempt.labCount} labs</span>}</td>
            <td className="px-3 py-3">{attempt.correctAnswers ?? '—'}</td>
            <td className="px-3 py-3">{attempt.missedAnswers ?? '—'}</td>
            <td className="px-3 py-3">{formatPercentage(attempt.percentage)}</td>
            <td className="px-3 py-3"><StatusBadge passed={attempt.passed} /></td>
            <td className="px-3 py-3 font-semibold text-slate-200">{attempt.score ?? '—'}</td>
            <td className="px-3 py-3"><Link to={`/history/${attempt.id}`} className="font-semibold text-brand-400 hover:text-brand-300">View</Link></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
