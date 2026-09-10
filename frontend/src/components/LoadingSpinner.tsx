export function LoadingSpinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-slate-400">
<<<<<<< HEAD
      <div className="h-5 w-5 border-2 border-brand-400 border-t-transparent rounded-full animate-spin" />
=======
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-400 border-t-transparent" />
>>>>>>> origin/main
      <span>{label}</span>
    </div>
  );
}
