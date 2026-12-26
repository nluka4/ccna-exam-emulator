import { Link } from 'react-router-dom';
import { ExamHistoryItem } from '../types';
import { formatDate, formatPercentage } from '../utils/format';
import { ModeBadge, StatusBadge } from './StatusBadge';

export function ExamHistoryTable({ attempts }: { attempts: ExamHistoryItem[] }) {
  if (attempts.length === 0) return <p className="py-10 text-center text-slate-500">No completed exams here yet.</p>;
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[820px] text-sm">
        <thead><tr className="border-b border-ink-600 text-left text-slate-500">
          {['Date', 'Type', 'Questions', 'Correct', 'Missed', 'Percentage', 'Score', 'Result', ''].map((title) => <th key={title} className="px-3 py-3 font-medium">{title || <span className="sr-only">Details</span>}</th>)}
        </tr></thead>
        <tbody className="tabular-nums">{attempts.map((attempt) => (
          <tr key={attempt.id} className="border-b border-ink-700 transition last:border-b-0 hover:bg-ink-700/40">
            <td className="px-3 py-3 text-slate-200">{formatDate(attempt.completedAt)}</td>
            <td className="px-3 py-3"><ModeBadge mode={attempt.mode} /></td>
            <td className="px-3 py-3">{attempt.totalQuestions}{(attempt.labCount ?? 0) > 0 && <span className="ml-1.5 text-xs text-slate-500">incl. {attempt.labCount} labs</span>}</td>
            <td className="px-3 py-3">{attempt.correctAnswers ?? '—'}</td>
            <td className="px-3 py-3">{attempt.missedAnswers ?? '—'}</td>
            <td className="px-3 py-3 font-medium text-fg">{formatPercentage(attempt.percentage)}</td>
            <td className="px-3 py-3">{attempt.score ?? '—'}</td>
            <td className="px-3 py-3"><StatusBadge passed={attempt.passed} /></td>
            <td className="px-3 py-3 text-right"><Link to={`/history/${attempt.id}`} aria-label={`Review the exam from ${formatDate(attempt.completedAt)}`} className="font-medium text-brand-400 hover:underline">Review</Link></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
