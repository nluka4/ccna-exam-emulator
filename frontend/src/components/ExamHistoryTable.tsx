import { Link } from 'react-router-dom';
import { ExamHistoryItem } from '../types';
import { formatDate, formatPercentage } from '../utils/format';
import { StatusBadge } from './StatusBadge';

export function ExamHistoryTable({ attempts }: { attempts: ExamHistoryItem[] }) {
<<<<<<< HEAD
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
=======
  if (attempts.length === 0) return <p className="py-10 text-center text-slate-500">No completed exams yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-[850px] w-full text-sm">
        <thead><tr className="border-b border-ink-600 text-left text-slate-400">
          {['Date', 'Questions', 'Correct Answers', 'Missed Answers', 'Percentage', 'Status', 'Score', 'Details'].map((title) => <th key={title} className="px-3 py-3 font-medium">{title}</th>)}
        </tr></thead>
        <tbody>{attempts.map((attempt) => (
          <tr key={attempt.id} className="border-b border-ink-700/80 transition hover:bg-ink-700/35">
            <td className="px-3 py-3 text-slate-200">{formatDate(attempt.completedAt)}</td>
            <td className="px-3 py-3">{attempt.totalQuestions}</td>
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
>>>>>>> origin/main
