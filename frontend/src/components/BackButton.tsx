import { useNavigate } from 'react-router-dom';

export function BackButton({ to }: { to?: string }) {
  const navigate = useNavigate();
  return (
    <button
      onClick={() => (to ? navigate(to) : navigate(-1))}
      className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-slate-100 mb-4 border border-ink-500 rounded-lg px-3 py-1.5 hover:bg-ink-700 transition-colors"
    >
      <span aria-hidden>←</span> Back
    </button>
  );
}
