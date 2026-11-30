import { DragDropPair, ExamQuestion } from '../types';
import { assetUrl } from '../utils/ccna';
import { AnswerOption } from './AnswerOption';
import { CodeBlock, RichText } from './CodeBlock';
import { DragDropInput } from './DragDropInput';

/**
 * Structured rendering of an exam question: text, commands, an approved spoiler-free
 * exhibit (never the original screenshot), then the answer input for its type.
 */
export function ExamQuestionView({ question, onToggleOption, onDragDropChange, disabled = false }: {
  question: ExamQuestion;
  onToggleOption: (label: string) => void;
  onDragDropChange: (pairs: DragDropPair[]) => void;
  disabled?: boolean;
}) {
  const multi = question.questionType === 'MULTIPLE_CHOICE';
  const exhibit = assetUrl(question.exhibitUrl);
  return (
    <div>
      <RichText text={question.questionText} className="text-lg font-semibold leading-8 text-white" />
      {multi && <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-amber-300">Select all answers that apply</p>}
      <CodeBlock code={question.codeBlock} className="mt-4" />
      {exhibit && <figure className="mt-4"><img src={exhibit} alt="Exhibit for this question" className="max-h-[32rem] w-auto max-w-full rounded-xl border border-ink-600 bg-white" /><figcaption className="mt-1 text-xs text-slate-500">Exhibit</figcaption></figure>}
      <div className="mt-5">
        {question.questionType === 'DRAG_AND_DROP' && question.dragDrop
          ? <DragDropInput definition={question.dragDrop} value={question.dragDropResponse} onChange={onDragDropChange} disabled={disabled} />
          : <div className="space-y-3">{question.options.map((option) => <AnswerOption key={option.label} label={option.label} text={option.text} selected={question.selectedOptionLabels.includes(option.label)} multi={multi} onToggle={() => onToggleOption(option.label)} disabled={disabled} />)}</div>}
      </div>
    </div>
  );
}
