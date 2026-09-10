import { ExamReviewQuestion } from '../types';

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