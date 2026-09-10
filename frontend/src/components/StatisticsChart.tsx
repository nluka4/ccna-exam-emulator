import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { HistoryPoint } from '../types';
import { formatShortDate } from '../utils/format';

export function StatisticsChart({ history }: { history: HistoryPoint[] }) {
  const data = history.map((item) => ({ ...item, label: formatShortDate(item.date) }));
  if (!data.length) return <p className="py-12 text-center text-slate-500">Complete an exam to see charts.</p>;
  return (
    <div className="space-y-8">
      <div className="h-72"><ResponsiveContainer width="100%" height="100%"><LineChart data={data}><CartesianGrid strokeDasharray="3 3" stroke="#263754" /><XAxis dataKey="label" stroke="#94a3b8" fontSize={12} /><YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={12} /><Tooltip contentStyle={{ background: '#101827', border: '1px solid #385073', borderRadius: 10 }} /><Line type="monotone" dataKey="percentage" name="Percentage" stroke="#46d596" strokeWidth={2.5} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
      <div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" stroke="#263754" /><XAxis dataKey="label" stroke="#94a3b8" fontSize={12} /><YAxis stroke="#94a3b8" fontSize={12} /><Tooltip contentStyle={{ background: '#101827', border: '1px solid #385073', borderRadius: 10 }} /><Legend /><Bar dataKey="correctAnswers" name="Correct" stackId="answers" fill="#20b678" /><Bar dataKey="missedAnswers" name="Incorrect" stackId="answers" fill="#ef4444" /></BarChart></ResponsiveContainer></div>
    </div>
  );
}
