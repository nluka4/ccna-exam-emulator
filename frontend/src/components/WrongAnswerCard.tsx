import { useState } from 'react';
import { ApiRequestError } from '../api/client';
import { labsApi } from '../api/labs';
import { LabReview, percent } from '../labs/LabReview';
import { formatDuration } from '../labs/terminalLogic';
import { LabSession } from '../labs/types';
import { ExamReviewQuestion } from '../types';
import { assetUrl } from '../utils/ccna';
import { RichText } from './CodeBlock';
import { DragDropReview } from './DragDropInput';
import { QuestionPicture } from './QuestionPicture';

/** Completed-attempt review of one question, including answer images when available. */
export function WrongAnswerCard({ question }: { question: ExamReviewQuestion }) {
  const [showImages, setShowImages] = useState(false);
  if (question.questionType === 'LAB') return <LabResultCard question={question} />;
  const selected = question.selectedOptionLabels;
  const unanswered = !question.answered;
  const answerImage = assetUrl(question.answerImageUrl);
  const questionImage = assetUrl(question.questionImageUrl);
  const exhibit = assetUrl(question.exhibitUrl);
  const picture = assetUrl(question.pictureUrl);
  const context = question.dayNumber ? `Day ${question.dayNumber} — ${question.topicName}` : question.domainLabel ?? '';
  return (
    <div className={`rounded-2xl border p-5 ${question.isCorrect ? 'border-brand-800/50 bg-brand-950/10' : 'border-red-900/70 bg-red-950/20'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"><span>Question {question.position}{unanswered && <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-300">Unanswered</span>}</span><span>{context}{question.source?.exam && ` · ${question.source.exam} Q${question.source.questionNumber ?? '?'}`}</span></div>
      <div className="mt-3"><QuestionPicture src={picture} questionText={question.questionText} codeBlock={question.codeBlock} textClassName="leading-7 text-slate-100" /></div>
      {exhibit && !picture && <img src={exhibit} alt="Exhibit" className="mt-3 max-h-80 w-auto max-w-full rounded-xl border border-ink-600 bg-white" />}

      {question.questionType === 'DRAG_AND_DROP' && question.dragDrop
        ? <div className="mt-4"><DragDropReview definition={question.dragDrop} response={question.dragDropResponse} correct={question.correctDragDrop} /></div>
        : <>
          <div className="mt-4 space-y-2">{question.options.map((option) => {
            const isCorrect = question.correctOptionLabels.includes(option.label);
            const isSelected = selected.includes(option.label);
            const classes = isCorrect ? 'border-brand-500/50 bg-brand-500/10 text-brand-200' : isSelected ? 'border-red-500/50 bg-red-500/10 text-red-200' : 'border-ink-700 text-slate-400';
            return <div key={option.label} className={`rounded-lg border px-3 py-2 text-sm ${classes}`}><strong className="mr-2">{option.label}.</strong><span className="whitespace-pre-line">{option.text}</span>{isCorrect && <span className="ml-2 text-xs font-semibold">✓ Correct answer</span>}{isSelected && !isCorrect && <span className="ml-2 text-xs font-semibold">✗ Your answer</span>}</div>;
          })}</div>
          <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2"><div><span className="text-slate-500">Your answer: </span><span className={question.isCorrect ? 'text-brand-300' : 'text-red-300'}>{selected.length ? selected.join(', ') : 'No answer'}</span></div><div><span className="text-slate-500">Correct answer: </span><span className="text-brand-300">{question.correctOptionLabels.join(', ')}</span></div></div>
        </>}

      {question.explanation && <div className="mt-4 rounded-xl bg-ink-900/60 p-4 text-sm leading-6 text-slate-300"><strong>Explanation:</strong> <RichText text={question.explanation} className="inline" /></div>}
      {question.referencesText && <p className="mt-2 text-xs text-slate-500"><strong>References:</strong> {question.referencesText}</p>}
      {(answerImage || questionImage) && <div className="mt-4">
        <button type="button" onClick={() => setShowImages((value) => !value)} className="text-sm font-semibold text-brand-400 hover:text-brand-300">{showImages ? 'Hide images' : answerImage ? 'Show answer image' : 'Show original question image'}</button>
        {showImages && <div className="mt-3 space-y-3">{answerImage && <img src={answerImage} alt="Answer image" className="max-w-full rounded-xl border border-ink-600 bg-white" />}{questionImage && <details><summary className="cursor-pointer text-xs text-slate-400">Original question image</summary><img src={questionImage} alt="Original question" className="mt-2 max-w-full rounded-xl border border-ink-600 bg-white" /></details>}</div>}
      </div>}
    </div>
  );
}

/** A lab inside a completed mock: partial credit first, the full review on request. */
function LabResultCard({ question }: { question: ExamReviewQuestion }) {
  const [session, setSession] = useState<LabSession | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lab = question.lab;
  const missed = lab?.objectives.filter((objective) => !objective.passed) ?? [];

  async function toggle() {
    setOpen(!open); setError(null);
    if (open || session || !question.labSessionId) return;
    try { setSession(await labsApi.get(question.labSessionId)); }
    catch (err) { setError(err instanceof ApiRequestError ? err.message : 'The lab review could not be loaded'); }
  }
  return (
    <div className={`rounded-2xl border p-5 ${question.isCorrect ? 'border-brand-800/50 bg-brand-950/10' : (question.earned ?? 0) > 0 ? 'border-amber-700/50 bg-amber-950/10' : 'border-red-900/70 bg-red-950/20'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"><span>Question {question.position} · Lab{!question.answered && <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-300">Not attempted</span>}</span><span>{question.domainLabel}{question.source?.exam && ` · ${question.source.exam} Q${question.source.questionNumber ?? '?'}`}</span></div>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3"><h3 className="font-bold text-white">{lab?.title ?? 'Lab'}</h3><span className="text-sm text-slate-300"><strong className="text-white">{percent(question.earned ?? 0)}</strong> of 1 point{lab && ` · ${formatDuration(lab.timeSeconds)}`}</span></div>
      {missed.length > 0 && <div className="mt-3 text-sm"><p className="text-slate-500">Missed requirements</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-300">{missed.map((objective) => <li key={objective.title}>{objective.title}</li>)}</ul></div>}
      {lab?.withheld ? <p className="mt-3 text-sm text-slate-500">The lab review opens again when the running mock exam ends.</p> : <button type="button" onClick={() => void toggle()} aria-expanded={open} className="mt-4 text-sm font-semibold text-brand-400 hover:text-brand-300">{open ? 'Hide the lab review' : 'Show the lab review and solution'}</button>}
      {open && error && <p className="mt-3 text-sm text-red-300">{error}</p>}
      {open && session?.review && <div className="mt-4 border-t border-ink-700 pt-4"><LabReview review={session.review} history={session.history} /></div>}
    </div>
  );
}
