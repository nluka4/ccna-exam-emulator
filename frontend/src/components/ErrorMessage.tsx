export function ErrorMessage({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="bg-red-950/40 border border-red-800 text-red-200 rounded-lg p-4 flex items-center justify-between gap-4">
      <span>{message}</span>
      {onRetry && (
        <button onClick={onRetry} className="text-sm underline hover:text-red-100 shrink-0">
          Retry
        </button>
      )}
    </div>
  );
}
