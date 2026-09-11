export function StatusBadge({ passed }: { passed: boolean | null }) {
  if (passed === null) return <span className="text-slate-500">—</span>;
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${passed ? 'border-brand-500/40 bg-brand-500/10 text-brand-300' : 'border-red-500/40 bg-red-500/10 text-red-300'}`}>
      {passed ? 'Passed' : 'Failed'}
    </span>
  );
}
