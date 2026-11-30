import { DragDropPair, ExamQuestion } from '../types';
import { assetUrl } from '../utils/ccna';
import { AnswerOption } from './AnswerOption';
import { DragDropInput } from './DragDropInput';
import { QuestionPicture } from './QuestionPicture';

/**
 * Renders an exam question: the source picture (header and answer choices removed, so it
 * cannot reveal the answer) or, without one, the text and commands; an approved exhibit;
 * then the answer input for its type.
 */
export function ExamQuestionView({ question, onToggleOption, onDragDropChange, disabled = false }: {
  question: ExamQuestion;
  onToggleOption: (label: string) => void;
  onDragDropChange: (pairs: DragDropPair[]) => void;
  disabled?: boolean;
}) {
  const multi = question.questionType === 'MULTIPLE_CHOICE';
  const exhibit = assetUrl(question.exhibitUrl);
  const picture = assetUrl(question.pictureUrl);
  return (
    <div>
      <QuestionPicture src={picture} questionText={question.questionText} codeBlock={question.codeBlock} />
      {multi && <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-amber-300">Select all answers that apply</p>}
      {exhibit && !picture && <figure className="mt-4"><img src={exhibit} alt="Exhibit for this question" className="max-h-[32rem] w-auto max-w-full rounded-xl border border-ink-600 bg-white" /><figcaption className="mt-1 text-xs text-slate-500">Exhibit</figcaption></figure>}
      <div className="mt-5">
        {question.questionType === 'DRAG_AND_DROP' && question.dragDrop
          ? <DragDropInput definition={question.dragDrop} value={question.dragDropResponse} onChange={onDragDropChange} disabled={disabled} />
          : <div className="space-y-3">{question.options.map((option) => <AnswerOption key={option.label} label={option.label} text={option.text} selected={question.selectedOptionLabels.includes(option.label)} multi={multi} onToggle={() => onToggleOption(option.label)} disabled={disabled} />)}</div>}
      </div>
    </div>
  );
}
