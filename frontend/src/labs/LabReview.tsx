import { useState } from 'react';
import { Card } from '../components/Card';
import { formatPercentage } from '../utils/format';
import { formatDuration } from './terminalLogic';
import { ConsoleEntry, LabGrade, LabReviewData, LabTask } from './types';

export const percent = (fraction: number | null) => (fraction === null ? '—' : formatPercentage(fraction * 100));
const points = (value: number) => Number(value.toFixed(1));

/** Requirement by requirement: what was needed, what was found and the points for it. */
export function ObjectiveList({ grade, tasks }: { grade: LabGrade; tasks: LabTask[] }) {
  const groups = [...tasks.map((task, index) => ({ id: task.id, title: `Task ${index + 1}`, text: task.text })), { id: 'save', title: 'Saving', text: 'Device configurations' }, { id: 'rules', title: 'Restrictions', text: 'Limits stated in the instructions' }];
  return (
    <div className="space-y-4">{groups.map((group) => {
      const items = grade.objectives.filter((objective) => objective.task === group.id);
      if (items.length === 0) return null;
      return (
        <section key={group.id}><h3 className="text-sm font-semibold text-fg">{group.title}<span className="ml-2 font-normal text-slate-500">{group.text}</span></h3>
          <ul className="mt-2 space-y-2">{items.map((objective) => <li key={objective.id} className={`rounded-xl border p-3 text-sm ${objective.passed ? 'border-ok-800/60 bg-ok-950/20' : 'border-red-900/70 bg-red-950/20'}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2"><span className={objective.passed ? 'text-ok-200' : 'text-red-200'}><span aria-hidden>{objective.passed ? '✓' : '✗'}</span><span className="sr-only">{objective.passed ? 'Met' : 'Not met'}:</span> {objective.title}</span><span className="tabular-nums text-slate-400">{points(objective.earned)} / {points(objective.weight)} points</span></div>
            {!objective.passed && <dl className="mt-2 space-y-2">{objective.checks.filter((check) => !check.passed).map((check, index) => <div key={index} className="grid gap-x-3 text-xs sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]"><dt className="break-words text-slate-400">{check.label}</dt><dd className="break-words"><span className="text-slate-500">Required: </span>{check.required}</dd><dd className="break-words"><span className="text-slate-500">Found: </span>{check.actual}</dd></div>)}
              {objective.checks.every((check) => check.passed) && <p className="text-xs text-slate-400">This already held at the start. It earns points together with completed tasks.</p>}</dl>}
          </li>)}</ul>
        </section>
      );
    })}</div>
  );
}

export function LabReview({ review, history }: { review: LabReviewData; history: ConsoleEntry[] }) {
  const [tab, setTab] = useState<'results' | 'solution' | 'commands'>('results');
  const devices = [...new Set(history.map((entry) => entry.device))];
  const tabs = [['results', 'Results'], ['solution', 'Example solution'], ['commands', 'Your commands']] as const;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Practice score', percent(review.fraction)], ['Points', `${points(review.grade.earnedPoints)} / ${points(review.grade.totalPoints)}`], ['Requirements met', `${review.grade.objectives.filter((objective) => objective.passed).length} / ${review.grade.objectives.length}`], ['Time', formatDuration(review.timeSeconds)]].map(([label, value]) => <div key={label} className="rounded-xl border border-ink-600 bg-ink-900/50 p-4"><div className="text-xl font-semibold text-fg">{value}</div><div className="mt-1 text-xs text-slate-500">{label}</div></div>)}</div>
      {!review.grade.attempted && <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100">No configuration was changed, so this lab earned no points.</p>}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Review sections">{tabs.map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${tab === id ? 'border-brand-400 bg-brand-500/15 text-brand-300' : 'border-ink-600 text-slate-400 hover:border-ink-500'}`}>{label}</button>)}</div>
      {tab === 'results' && <ObjectiveList grade={review.grade} tasks={review.tasks} />}
      {tab === 'solution' && <div className="space-y-4"><p className="text-sm text-slate-400">One way to solve the lab. Other commands with the same result earn the same points.</p>{review.solution.map((block, index) => <div key={index}><h3 className="text-sm font-semibold text-fg">{block.device}</h3><pre className="mt-1 always-dark overflow-x-auto rounded-xl border border-ink-700 bg-console text-slate-200 p-3 font-mono text-xs leading-5">{block.commands.filter(Boolean).join('\n')}</pre></div>)}
        <div><h3 className="text-sm font-semibold text-fg">Commands that verify the result</h3><ul className="mt-1 space-y-1 font-mono text-xs text-slate-300">{review.verification.map((command) => <li key={command}>{command}</li>)}</ul></div></div>}
      {tab === 'commands' && (devices.length === 0 ? <p className="text-sm text-slate-400">No commands were entered.</p> : <div className="space-y-4">{devices.map((device) => <div key={device}><h3 className="text-sm font-semibold text-fg">{device}</h3><pre className="mt-1 max-h-96 always-dark overflow-auto rounded-xl border border-ink-700 bg-console text-slate-200 p-3 font-mono text-xs leading-5">{history.filter((entry) => entry.device === device).map((entry) => `${entry.prompt}${entry.input}${entry.output ? `\n${entry.output}` : ''}`).join('\n')}</pre></div>)}</div>)}
    </div>
  );
}

export function LabReviewCard({ review, history }: { review: LabReviewData; history: ConsoleEntry[] }) {
  return <Card className="p-5 sm:p-6"><LabReview review={review} history={history} /></Card>;
}
