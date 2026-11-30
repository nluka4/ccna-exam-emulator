import { useState } from 'react';
import { Question } from '../types';
import { assetUrl, domainLabel, QUESTION_TYPE_LABELS } from '../utils/ccna';
import { RichText } from './CodeBlock';
import { QuestionEditor } from './QuestionEditor';
import { QuestionImages } from './QuestionImages';
import { QuestionPicture } from './QuestionPicture';

export function QuestionCard({ question, number, onUpdated }: { question: Question; number: number; onUpdated?: (question: Question) => void }) {
  const [editing, setEditing] = useState(false);
  const pendingFlags = question.reviewResolvedAt ? [] : question.reviewFlags;
  const itemText = (id: string) => question.dragDrop?.items.find((item) => item.id === id)?.text ?? id;
  return (
    <div className="rounded-2xl border border-ink-600 bg-ink-850 p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-brand-400">Question {number}</span>
        {question.externalId && <span className="font-mono text-[11px] text-slate-500">{question.externalId}</span>}
        {question.source && <span className="rounded-md border border-ink-600 px-2 py-0.5 text-[11px] text-slate-400">{question.source.exam} · Q{question.source.questionNumber}{question.source.pages ? ` · p.${question.source.pages}` : ''}</span>}
        {question.topic && <span className="rounded-md border border-ink-600 px-2 py-0.5 text-[11px] text-slate-400">Day {question.topic.dayNumber}</span>}
        <span className={`rounded-md border px-2 py-0.5 text-[11px] ${question.domain ? 'border-brand-700/60 text-brand-300' : 'border-amber-600/50 text-amber-300'}`}>{domainLabel(question.domain)}</span>
        <span className="text-xs text-slate-500">{QUESTION_TYPE_LABELS[question.questionType]}</span>
        <span className={`ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${question.mockEligible ? 'bg-brand-500/10 text-brand-300' : 'bg-ink-700 text-slate-400'}`}>{question.mockEligible ? 'Mock-eligible' : 'Not in mock'}</span>
        {onUpdated && <button type="button" onClick={() => setEditing((value) => !value)} className="text-xs font-semibold text-brand-400 hover:text-brand-300">{editing ? 'Close editor' : 'Edit / review'}</button>}
      </div>

      {question.lockedByActiveAttempt && <p className="mb-3 rounded-lg border border-amber-600/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">This question is part of an exam in progress, so its answer, explanation and images are hidden until that exam ends.</p>}
      {pendingFlags.length > 0 && <div className="mb-3 rounded-lg border border-amber-600/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"><strong>OCR warnings:</strong><ul className="mt-1 list-disc pl-5">{pendingFlags.map((flag) => <li key={flag.issue}>{flag.issue} <span className="text-amber-200/50">({flag.source})</span></li>)}</ul></div>}
      {question.reviewResolvedAt && question.reviewFlags.length > 0 && <p className="mb-3 text-[11px] text-slate-500">OCR review marked resolved.</p>}
      {!question.mockEligible && question.ineligibleReasons.length > 0 && <ul className="mb-3 space-y-1 text-xs text-slate-400">{question.ineligibleReasons.map((reason) => <li key={reason.code}>• {reason.message}</li>)}</ul>}

      <QuestionPicture src={assetUrl(question.images.picture)} questionText={question.questionText || '(no question text)'} codeBlock={question.codeBlock} textClassName="text-base leading-7 text-slate-100" />

      {question.questionType === 'LAB' && question.rawOptions && <div className="mt-4"><h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Tasks</h4><RichText text={question.rawOptions.replace(/\\n/g, '\n')} className="mt-1 text-sm leading-6 text-slate-300" /></div>}

      {(question.questionType === 'SINGLE_CHOICE' || question.questionType === 'MULTIPLE_CHOICE') && <div className="mt-4 space-y-2">{question.options.map((option) => (
        <div key={option.id} className={`rounded-lg border px-3 py-2 text-sm ${option.isCorrect ? 'border-brand-500/40 bg-brand-500/10 text-brand-200' : 'border-ink-700 text-slate-400'}`}>
          <strong className="mr-2">{option.label}.</strong><span className="whitespace-pre-line">{option.text}</span>{option.isCorrect && <span className="ml-2 text-xs font-semibold">✓ Correct</span>}
        </div>
      ))}{question.options.length === 0 && <p className="text-sm text-slate-500">No options could be parsed. Raw: <span className="font-mono text-xs">{question.rawOptions}</span></p>}</div>}

      {question.questionType === 'DRAG_AND_DROP' && question.dragDrop && <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div><h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Items</h4><ul className="mt-1 space-y-1">{question.dragDrop.items.map((item) => <li key={item.id} className="rounded-md border border-ink-700 px-2 py-1 text-sm text-slate-300">{item.text}</li>)}</ul></div>
        <div><h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{question.dragDrop.mode === 'CATEGORY' ? 'Categories' : 'Targets'}</h4><ul className="mt-1 space-y-1">{question.dragDrop.targets.map((target) => {
          const keyed = question.dragDrop?.key.filter((pair) => pair.targetId === target.id).map((pair) => itemText(pair.itemId)) ?? [];
          return <li key={target.id} className="rounded-md border border-ink-700 px-2 py-1 text-sm text-slate-300">{target.text}{keyed.length > 0 && <span className="ml-2 text-brand-300">→ {keyed.join(', ')}</span>}</li>;
        })}</ul></div>
        {!question.dragDrop.validated && <p className="text-xs text-amber-200 sm:col-span-2">Mapping not validated: {question.dragDrop.issues.join('; ') || 'answer unknown'}. Compare with the images below.</p>}
      </div>}

      {question.explanation && <div className="mt-4 rounded-xl border border-ink-700 bg-ink-900/40 p-4 text-sm leading-6"><span className="font-semibold text-slate-300">Explanation: </span><RichText text={question.explanation} className="inline text-slate-400" /></div>}
      {question.referencesText && <p className="mt-2 text-xs text-slate-500"><span className="font-semibold">References:</span> {question.referencesText}</p>}
      <QuestionImages question={question} onUpdated={onUpdated} />
      {editing && onUpdated && <QuestionEditor question={question} onSaved={(updated) => { onUpdated(updated); }} />}
    </div>
  );
}
