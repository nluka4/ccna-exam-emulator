export function ErrorMessage({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
<<<<<<< HEAD
    <div className="bg-red-950/40 border border-red-800 text-red-200 rounded-lg p-4 flex items-center justify-between gap-4">
      <span>{message}</span>
      {onRetry && (
        <button onClick={onRetry} className="text-sm underline hover:text-red-100 shrink-0">
          Retry
        </button>
      )}
=======
    <div className="flex items-center justify-between gap-4 rounded-xl border border-red-800/80 bg-red-950/40 p-4 text-sm text-red-200">
      <span>{message}</span>
      {onRetry && <button type="button" onClick={onRetry} className="shrink-0 font-semibold underline">Retry</button>}
>>>>>>> origin/main
    </div>
  );
}
