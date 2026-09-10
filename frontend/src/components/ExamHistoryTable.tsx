import { Link } from 'react-router-dom';
import { ExamHistoryItem } from '../types';
import { formatDate, formatPercentage } from '../utils/format';
import { StatusBadge } from './StatusBadge';

export function ExamHistoryTable({ attempts }: { attempts: ExamHistoryItem[] }) {
  if (attempts.length === 0) {
    return <p className="text-slate-400 py-8 text-center">No exam attempts yet. Start an exam to build your history.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-slate-400 border-b border-ink-600">
            <th className="py-3 pr-4 font-medium">Date</th>
            <th className="py-3 pr-4 font-medium">Questions</th>
            <th className="py-3 pr-4 font-medium">Correct</th>
            <th className="py-3 pr-4 font-medium">Missed</th>
            <th className="py-3 pr-4 font-medium">Percentage</th>
            <th className="py-3 pr-4 font-medium">Status</th>
            <th className="py-3 pr-4 font-medium">Score</th>
            <th className="py-3 pr-4 font-medium">Details</th>
          </tr>
        </thead>
        <tbody>
          {attempts.map((a) => (
            <tr key={a.id} className="border-b border-ink-700 hover:bg-ink-700/40">
              <td className="py-3 pr-4 text-slate-200">{formatDate(a.completedAt)}</td>
              <td className="py-3 pr-4 text-slate-300">{a.totalQuestions}</td>
              <td className="py-3 pr-4 text-slate-300">{a.correctAnswers}</td>
              <td className="py-3 pr-4 text-slate-300">{a.missedAnswers}</td>
              <td className="py-3 pr-4 text-slate-300">{formatPercentage(a.percentage)}</td>
              <td className="py-3 pr-4">
                <StatusBadge passed={a.passed} />
              </td>
              <td className="py-3 pr-4 text-slate-300">{a.score ?? '—'}</td>
              <td className="py-3 pr-4">
                <Link to={`/history/${a.id}`} className="text-brand-400 hover:text-brand-300 underline">
                  View
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}