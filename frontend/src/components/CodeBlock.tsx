/** Renders CLI output/configuration exactly as imported: line breaks and indentation kept. */
export function CodeBlock({ code, className = '' }: { code: string | null | undefined; className?: string }) {
  if (!code) return null;
  return (
    <pre className={`overflow-x-auto whitespace-pre rounded-xl border border-ink-700 bg-ink-950/80 p-4 font-mono text-xs leading-5 text-slate-200 ${className}`}>{code}</pre>
  );
}

/** Multi-line prose (question text, explanations) with preserved line breaks. */
export function RichText({ text, className = '' }: { text: string | null | undefined; className?: string }) {
  if (!text) return null;
  return <p className={`whitespace-pre-line break-words ${className}`}>{text}</p>;
}
