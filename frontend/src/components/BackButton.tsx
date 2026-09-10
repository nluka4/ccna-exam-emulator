import { useNavigate } from 'react-router-dom';

export function BackButton({ to }: { to?: string }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => to ? navigate(to) : navigate(-1)}
      className="inline-flex items-center gap-2 rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-sm text-slate-300 transition hover:border-ink-500 hover:text-white"
    >
      <span aria-hidden>←</span> Back
    </button>
  );
}
