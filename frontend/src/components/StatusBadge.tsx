export function StatusBadge({ passed }: { passed: boolean | null }) {
  if (passed === null) return <span className="text-slate-400">—</span>;
  return (
    <span
      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
        passed ? 'bg-brand-500/20 text-brand-300 border border-brand-500/40' : 'bg-red-500/20 text-red-300 border border-red-500/40'
      }`}
    >
      {passed ? 'Passed' : 'Failed'}
    </span>
  );
}
