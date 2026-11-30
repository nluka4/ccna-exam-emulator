import { useState } from 'react';
import { ApiRequestError } from '../api/client';
import { questionsApi, QuestionUpdate } from '../api/questions';
import { topicsApi } from '../api/topics';
import { useAsync } from '../hooks/useAsync';
import { CcnaDomain, Question, QuestionType } from '../types';
import { CCNA_DOMAINS, QUESTION_TYPE_LABELS } from '../utils/ccna';
import { Button } from './Button';
import { ErrorMessage } from './ErrorMessage';

const inputClass = 'w-full rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600';

/**
 * Corrects an imported question. Options and answers are edited in the same text format
 * as the archive ("A. text || B. text", "A, D", "ITEMS: … || TARGETS: …", "target -> item"),
 * and the server re-validates them exactly like the importer does.
 */
export function QuestionEditor({ question, onSaved }: { question: Question; onSaved: (question: Question) => void }) {
  const imported = Boolean(question.source) || question.rawOptions !== null;
  const [domain, setDomain] = useState<CcnaDomain | ''>(question.domain ?? '');
  const [topicDay, setTopicDay] = useState<string>(question.topic ? String(question.topic.dayNumber) : '');
  const topics = useAsync(() => topicsApi.list(), []);
  const [questionType, setQuestionType] = useState<QuestionType>(question.questionType);
  const [questionText, setQuestionText] = useState(question.questionText);
  const [codeBlock, setCodeBlock] = useState(question.codeBlock ?? '');
  const [rawOptions, setRawOptions] = useState(question.rawOptions ?? '');
  const [rawCorrectAnswer, setRawCorrectAnswer] = useState(question.rawCorrectAnswer ?? '');
  const [explanation, setExplanation] = useState(question.explanation);
  const [exhibitRequired, setExhibitRequired] = useState(question.exhibitRequired);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(extra: QuestionUpdate = {}) {
    setSaving(true); setError(null); setSaved(false);
    const patch: QuestionUpdate = { ...extra };
    if ((domain || null) !== question.domain) patch.domain = domain || null;
    if (topicDay !== (question.topic ? String(question.topic.dayNumber) : '')) patch.topicDay = topicDay ? Number(topicDay) : null;
    if (questionText !== question.questionText) patch.questionText = questionText;
    if (codeBlock !== (question.codeBlock ?? '')) patch.codeBlock = codeBlock || null;
    if (explanation !== question.explanation && !question.lockedByActiveAttempt) patch.explanation = explanation;
    if (exhibitRequired !== question.exhibitRequired) patch.exhibitRequired = exhibitRequired;
    if (imported && !question.lockedByActiveAttempt) {
      if (questionType !== question.questionType) patch.questionType = questionType;
      if (rawOptions !== (question.rawOptions ?? '')) patch.rawOptions = rawOptions;
      if (rawCorrectAnswer !== (question.rawCorrectAnswer ?? '')) patch.rawCorrectAnswer = rawCorrectAnswer;
    }
    try {
      const updated = await questionsApi.update(question.id, patch);
      onSaved(updated); setSaved(true);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'The question could not be saved');
    } finally {
      setSaving(false);
    }
  }

  const answerHint = questionType === 'DRAG_AND_DROP'
    ? 'target -> item || target -> item (or UNKNOWN)'
    : questionType === 'MULTIPLE_CHOICE' ? 'e.g. A, D (or UNKNOWN)' : 'e.g. C (or UNKNOWN)';
  return (
    <div className="mt-5 space-y-3 rounded-xl border border-brand-800/50 bg-ink-900/60 p-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <label className="text-xs text-slate-400">Course day<select value={topicDay} onChange={(event) => setTopicDay(event.target.value)} className={`${inputClass} mt-1`}><option value="">Not in a course day</option>{(topics.data ?? []).map((topic) => <option key={topic.id} value={topic.dayNumber}>Day {topic.dayNumber} — {topic.name}</option>)}</select></label>
        <label className="text-xs text-slate-400">CCNA domain<select value={domain} onChange={(event) => setDomain(event.target.value as CcnaDomain | '')} className={`${inputClass} mt-1`}><option value="">Unassigned</option>{CCNA_DOMAINS.map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}</select>{question.source?.category && <span className="mt-1 block text-[11px] text-slate-500">Source category: “{question.source.category}”</span>}</label>
        {imported && <label className="text-xs text-slate-400">Question type<select value={questionType} onChange={(event) => setQuestionType(event.target.value as QuestionType)} disabled={question.lockedByActiveAttempt} className={`${inputClass} mt-1`}>{Object.entries(QUESTION_TYPE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
        <label className="flex items-center gap-2 self-end text-xs text-slate-300"><input type="checkbox" checked={exhibitRequired} onChange={(event) => setExhibitRequired(event.target.checked)} className="accent-brand-500" />Needs an exhibit image to be solvable</label>
      </div>
      <label className="block text-xs text-slate-400">Question text<textarea value={questionText} onChange={(event) => setQuestionText(event.target.value)} rows={3} className={`${inputClass} mt-1`} /></label>
      <label className="block text-xs text-slate-400">Commands / code (indentation is preserved)<textarea value={codeBlock} onChange={(event) => setCodeBlock(event.target.value)} rows={4} className={`${inputClass} mt-1 font-mono text-xs`} /></label>
      {imported && !question.lockedByActiveAttempt && <>
        <label className="block text-xs text-slate-400">{questionType === 'LAB' ? 'Tasks' : questionType === 'DRAG_AND_DROP' ? 'Items and targets — ITEMS: a | b || TARGETS: x | y' : 'Options — A. text || B. text'}<textarea value={rawOptions} onChange={(event) => setRawOptions(event.target.value)} rows={3} className={`${inputClass} mt-1 font-mono text-xs`} /></label>
        {questionType !== 'LAB' && questionType !== 'OTHER' && <label className="block text-xs text-slate-400">Correct answer — {answerHint}<input value={rawCorrectAnswer} onChange={(event) => setRawCorrectAnswer(event.target.value)} className={`${inputClass} mt-1 font-mono text-xs`} /></label>}
      </>}
      {!question.lockedByActiveAttempt && <label className="block text-xs text-slate-400">Explanation<textarea value={explanation} onChange={(event) => setExplanation(event.target.value)} rows={3} className={`${inputClass} mt-1`} /></label>}
      {question.scoringIssues.length > 0 && <ul className="space-y-1 text-xs text-amber-200">{question.scoringIssues.map((issue) => <li key={issue.code}>⚠ {issue.message}</li>)}</ul>}
      {error && <ErrorMessage message={error} />}
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
        {question.reviewFlags.length > 0 && (question.reviewResolvedAt
          ? <Button variant="ghost" onClick={() => void save({ reviewResolved: false })} disabled={saving}>Reopen OCR review</Button>
          : <Button variant="secondary" onClick={() => void save({ reviewResolved: true })} disabled={saving}>Save & mark OCR review resolved</Button>)}
        {saved && <span className="text-xs text-brand-300">Saved.</span>}
      </div>
    </div>
  );
}
