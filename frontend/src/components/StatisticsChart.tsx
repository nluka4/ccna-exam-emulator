import { ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { HistoryPoint } from '../types';
import { formatShortDate } from '../utils/format';
import { Card } from './Card';

const color = (name: string) => `rgb(var(--${name}))`;
const axis = { stroke: color('ink-500'), tick: { fill: color('slate-500') }, fontSize: 12, tickLine: false } as const;
const grid = <CartesianGrid vertical={false} stroke={color('ink-700')} />;
const tooltip = {
  contentStyle: { background: color('ink-850'), border: `1px solid ${color('ink-500')}`, borderRadius: 6, color: color('slate-200'), fontSize: 13 },
  labelStyle: { color: color('fg'), fontWeight: 500 },
  itemStyle: { color: color('slate-200') },
};
const PASS_MARK = 82.5;

/** Two charts, because a percentage and a number of questions do not share a scale. */
export function StatisticsChart({ history }: { history: HistoryPoint[] }) {
  // Several exams can fall on one day, so the axis uses the position and shows the date.
  const data = history.map((item, index) => ({ ...item, index, title: `${formatShortDate(item.date)}, ${item.mode === 'MOCK' ? 'mock exam' : 'practice'}` }));
  if (!data.length) return <Card className="px-6 py-16 text-center text-slate-500">Complete an exam of this type to see its charts.</Card>;
  const x = <XAxis dataKey="index" {...axis} minTickGap={28} tickFormatter={(index: number) => formatShortDate(data[index]?.date ?? null)} />;
  const title = (index: number) => data[index]?.title ?? '';
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Panel title="Score per exam" note={`Percentage of correct answers. The dashed line is the ${PASS_MARK}% pass mark.`}>
        <LineChart data={data} margin={{ left: -18, right: 12, top: 8 }}>{grid}{x}<YAxis domain={[0, 100]} {...axis} /><Tooltip {...tooltip} labelFormatter={title} formatter={(value) => [`${value}%`, 'Score']} /><ReferenceLine y={PASS_MARK} stroke={color('slate-500')} strokeDasharray="5 5" /><Line type="linear" dataKey="percentage" name="Score" stroke={color('brand-600')} strokeWidth={2} dot={{ r: 4, fill: color('brand-600'), stroke: color('ink-850'), strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} /></LineChart>
      </Panel>
      <Panel title="Answers per exam" note="Number of questions answered correctly and incorrectly. Unanswered questions count as incorrect.">
        <BarChart data={data} margin={{ left: -18, right: 12, top: 8 }}>{grid}{x}<YAxis {...axis} allowDecimals={false} /><Tooltip {...tooltip} labelFormatter={title} cursor={{ fill: color('ink-700'), fillOpacity: 0.5 }} /><Legend iconType="square" iconSize={10} formatter={(value) => <span className="text-sm text-slate-300">{value}</span>} /><Bar dataKey="correctAnswers" name="Correct" stackId="answers" fill={color('brand-600')} stroke={color('ink-850')} strokeWidth={1} maxBarSize={28} isAnimationActive={false} /><Bar dataKey="missedAnswers" name="Incorrect" stackId="answers" fill={color('red-500')} stroke={color('ink-850')} strokeWidth={1} radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} /></BarChart>
      </Panel>
    </div>
  );
}

function Panel({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return <Card className="p-5 sm:p-6"><h2 className="text-lg font-medium text-fg">{title}</h2><p className="mt-1 text-sm text-slate-500">{note}</p><div className="mt-5 h-72"><ResponsiveContainer width="100%" height="100%">{children as JSX.Element}</ResponsiveContainer></div></Card>;
}
