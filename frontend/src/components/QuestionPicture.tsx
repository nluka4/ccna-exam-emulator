import { useState } from 'react';
import { CodeBlock, RichText } from './CodeBlock';

/**
 * Shows a question the way it appears in the source exam: the original page as a picture
 * (topology, command output and wording exactly as printed, without the answer choices).
 * The OCR text version can contain reading errors, so it stays behind a toggle. Questions
 * without a picture show their text directly.
 */
export function QuestionPicture({ src, questionText, codeBlock, textClassName = 'text-lg font-semibold leading-8 text-fg' }: {
  src: string | null;
  questionText: string;
  codeBlock?: string | null;
  textClassName?: string;
}) {
  const [showText, setShowText] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return <div><RichText text={questionText} className={textClassName} /><CodeBlock code={codeBlock} className="mt-4" /></div>;
  }
  return (
    <div>
      <a href={src} target="_blank" rel="noreferrer" className="block overflow-x-auto" title="Open the picture full size">
        <img src={src} alt="Question as printed in the source exam" onError={() => setFailed(true)} className="w-full min-w-[600px] max-w-4xl rounded-xl border border-ink-600 bg-white sm:min-w-0" />
      </a>
      <button type="button" onClick={() => setShowText((value) => !value)} className="mt-2 text-xs font-semibold text-slate-400 hover:text-slate-200">
        {showText ? 'Hide text version' : 'Show text version (copied from the PDF, may contain reading errors)'}
      </button>
      {showText && <div className="mt-2 rounded-xl border border-ink-700 bg-ink-900/40 p-3"><RichText text={questionText} className="text-sm leading-6 text-slate-300" /><CodeBlock code={codeBlock} className="mt-3" /></div>}
    </div>
  );
}
