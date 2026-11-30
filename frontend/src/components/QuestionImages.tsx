import { useState } from 'react';
import { ApiRequestError } from '../api/client';
import { exhibitApi } from '../api/questions';
import { Question } from '../types';
import { assetUrl } from '../utils/ccna';
import { Button } from './Button';
import { ErrorMessage } from './ErrorMessage';

function Figure({ src, label }: { src: string; label: string }) {
  return <figure><a href={src} target="_blank" rel="noreferrer"><img src={src} alt={label} loading="lazy" className="max-h-[40rem] w-auto max-w-full rounded-xl border border-ink-600 bg-white" /></a><figcaption className="mt-1 text-xs text-slate-500">{label} (click to open full size)</figcaption></figure>;
}

/** Original question/answer screenshots plus the spoiler-free exhibit approval used by the mock. */
export function QuestionImages({ question, onUpdated }: { question: Question; onUpdated?: (question: Question) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const questionImage = assetUrl(question.images.question);
  const answerImage = assetUrl(question.images.answer);
  const exhibit = assetUrl(question.images.exhibit);
  const approved = Boolean(question.exhibitApprovedAt && question.images.exhibit);
  if (!questionImage && !answerImage && !exhibit && !question.exhibitRequired) return null;

  async function run(action: () => Promise<Question>) {
    setBusy(true); setError(null);
    try { onUpdated?.(await action()); }
    catch (err) { setError(err instanceof ApiRequestError ? err.message : 'Could not update the exhibit'); }
    finally { setBusy(false); }
  }

  const available = [questionImage && 'question', answerImage && 'answer'].filter(Boolean).join(' + ') || 'no original images';
  const exhibitState = question.exhibitRequired ? ` · exhibit ${approved ? 'approved' : 'needed for the mock'}` : approved ? ' · exhibit approved' : '';
  return (
    <div className="mt-4 rounded-xl border border-ink-700 bg-ink-900/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOpen((value) => !value)} className="text-sm font-semibold text-brand-400 hover:text-brand-300">{open ? 'Hide images' : 'Show original images'}</button>
        <span className="text-xs text-slate-500">{available}{exhibitState}</span>
      </div>
      {open && <div className="mt-3 space-y-4">
        {questionImage && <Figure src={questionImage} label="Original question image (may highlight the answer)" />}
        {answerImage && <Figure src={answerImage} label="Answer image" />}
        <div className="rounded-lg border border-ink-600 p-3">
          <p className="text-sm font-semibold text-slate-200">Extra exhibit (optional)</p>
          <p className="mt-1 text-xs text-slate-500">Exams show this question's picture automatically, without its title line and answer choices, so the answer is never visible. Only questions without a picture need an exhibit here: upload one that does not show the answer.</p>
          {exhibit && <div className="mt-3"><Figure src={exhibit} label={approved ? 'Approved exhibit' : 'Exhibit (approval revoked)'} /></div>}
          {onUpdated && !question.lockedByActiveAttempt && <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center rounded-lg border border-ink-500 bg-ink-700 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-ink-600">Upload spoiler-free exhibit<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void run(() => exhibitApi.upload(question.id, file)); }} /></label>
            {questionImage && <Button variant="ghost" className="text-xs" disabled={busy} onClick={() => void run(() => exhibitApi.approveOriginal(question.id))}>Original image is spoiler-free: approve</Button>}
            {approved && <Button variant="ghost" className="text-xs" disabled={busy} onClick={() => void run(() => exhibitApi.revoke(question.id))}>Revoke approval</Button>}
          </div>}
          {error && <div className="mt-2"><ErrorMessage message={error} /></div>}
        </div>
      </div>}
    </div>
  );
}
