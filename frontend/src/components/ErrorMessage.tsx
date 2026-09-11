export function ErrorMessage({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-red-800/80 bg-red-950/40 p-4 text-sm text-red-200">
      <span>{message}</span>
      {onRetry && <button type="button" onClick={onRetry} className="shrink-0 font-semibold underline">Retry</button>}
    </div>
  );
}
