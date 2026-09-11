import { ExamReviewQuestion } from '../types';

export function WrongAnswerCard({ question }: { question: ExamReviewQuestion }) {
  const selected = question.selectedOptionLabels;
  return (
    <div className={`rounded-2xl border p-5 ${question.isCorrect ? 'border-brand-800/50 bg-brand-950/10' : 'border-red-900/70 bg-red-950/20'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"><span>Question {question.position}</span><span>Day {question.dayNumber} — {question.topicName}</span></div>
      <p className="mt-3 leading-7 text-slate-100">{question.questionText}</p>
      <div className="mt-4 space-y-2">{question.options.map((option) => {
        const isCorrect = question.correctOptionLabels.includes(option.label);
        const isSelected = selected.includes(option.label);
        const classes = isCorrect ? 'border-brand-500/50 bg-brand-500/10 text-brand-200' : isSelected ? 'border-red-500/50 bg-red-500/10 text-red-200' : 'border-ink-700 text-slate-400';
        return <div key={option.label} className={`rounded-lg border px-3 py-2 text-sm ${classes}`}><strong className="mr-2">{option.label}.</strong>{option.text}{isCorrect && <span className="ml-2 text-xs font-semibold">✓ Correct answer</span>}{isSelected && !isCorrect && <span className="ml-2 text-xs font-semibold">✗ Your answer</span>}</div>;
      })}</div>
      <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2"><div><span className="text-slate-500">Your answer: </span><span className={question.isCorrect ? 'text-brand-300' : 'text-red-300'}>{selected.length ? selected.join(', ') : 'No answer'}</span></div><div><span className="text-slate-500">Correct answer: </span><span className="text-brand-300">{question.correctOptionLabels.join(', ')}</span></div></div>
      <div className="mt-4 rounded-xl bg-ink-900/60 p-4 text-sm leading-6 text-slate-300"><strong>Explanation:</strong> {question.explanation}</div>
    </div>
  );
}
