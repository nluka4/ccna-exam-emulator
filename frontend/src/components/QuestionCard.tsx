import { Question } from '../types';

export function QuestionCard({ question, number }: { question: Question; number: number }) {
  return (
    <div className="rounded-2xl border border-ink-600 bg-ink-850 p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-brand-400">Question {number}</span>
        <span className="text-xs text-slate-500">{question.questionType.replace('_', ' ')}</span>
      </div>
      <p className="text-base leading-7 text-slate-100">{question.questionText}</p>
      <div className="mt-4 space-y-2">{question.options.map((option) => (
        <div key={option.id} className={`rounded-lg border px-3 py-2 text-sm ${option.isCorrect ? 'border-brand-500/40 bg-brand-500/10 text-brand-200' : 'border-ink-700 text-slate-400'}`}>
          <strong className="mr-2">{option.label}.</strong>{option.text}{option.isCorrect && <span className="ml-2 text-xs font-semibold">✓ Correct</span>}
        </div>
      ))}</div>
      <div className="mt-4 rounded-xl border border-ink-700 bg-ink-900/40 p-4 text-sm leading-6"><span className="font-semibold text-slate-300">Explanation: </span><span className="text-slate-400">{question.explanation}</span></div>
    </div>
  );
}
