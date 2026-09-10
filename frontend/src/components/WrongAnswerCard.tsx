import { ExamReviewQuestion } from '../types';

<<<<<<< HEAD
export function WrongAnswerCard({ question, index }: { question: ExamReviewQuestion; index: number }) {
  const selected = question.selectedOptionLabels ?? [];
  return (
    <div className="border border-red-800/50 bg-red-950/20 rounded-lg p-5">
      <div className="text-sm text-slate-500 mb-1">Question {index + 1}</div>
      <div className="text-xs text-slate-500 mb-2">
        Topic: Day {question.dayNumber} — {question.topicName}
      </div>
      <p className="text-slate-100 mb-3">{question.questionText}</p>

      <div className="space-y-1.5 mb-3">
        {question.options.map((o) => {
          const isSelected = selected.includes(o.label);
          const isCorrect = question.correctOptionLabels.includes(o.label);
          let cls = 'border-ink-600 text-slate-300';
          if (isCorrect) cls = 'border-brand-500/50 bg-brand-500/10 text-brand-200';
          else if (isSelected) cls = 'border-red-500/50 bg-red-500/10 text-red-200';
          return (
            <div key={o.label} className={`text-sm px-3 py-1.5 rounded-lg border ${cls}`}>
              <span className="font-semibold mr-2">{o.label}.</span>
              {o.text}
              {isCorrect && <span className="ml-2 text-xs">✓ Correct answer</span>}
              {isSelected && !isCorrect && <span className="ml-2 text-xs">✗ Your answer</span>}
            </div>
          );
        })}
      </div>

      <div className="text-sm space-y-1">
        <div>
          <span className="text-slate-500">Your answer: </span>
          <span className="text-red-300">{selected.length > 0 ? selected.join(', ') : 'No answer'}</span>
        </div>
        <div>
          <span className="text-slate-500">Correct answer: </span>
          <span className="text-brand-300">{question.correctOptionLabels.join(', ')}</span>
        </div>
        <div>
          <span className="text-slate-500">Explanation: </span>
          <span className="text-slate-300">{question.explanation}</span>
        </div>
      </div>
    </div>
  );
}
=======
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
>>>>>>> origin/main
