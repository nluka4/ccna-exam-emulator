import { DeviceKind } from './types';

/** Original line icons, drawn around (0, 0) in a 56 x 40 box. */
export function DeviceIcon({ kind, muted = false }: { kind: DeviceKind; muted?: boolean }) {
  const stroke = muted ? 'rgb(var(--slate-600))' : 'rgb(var(--brand-400))';
  const fill = muted ? 'rgb(var(--ink-700))' : 'rgb(var(--brand-950))';
  const line = { stroke, strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (kind === 'router') return (
    <g {...line} fill={fill}>
      <path d="M-26 -7v14c0 6 12 10 26 10s26-4 26-10v-14" />
      <ellipse cx="0" cy="-7" rx="26" ry="10" />
      <path fill="none" d="M-15 -10l9 3m-9 0l9 0m0 0l-4 -3M15 -4l-9 -3m9 0l-9 0m0 0l4 3M-4 -13l4 3l4 -3M-4 -1l4 -3l4 3" />
    </g>
  );
  if (kind === 'switch') return (
    <g {...line} fill={fill}>
      <path d="M-28 -4l8 -10h48l-8 10z" />
      <path d="M-28 -4h48v16h-48z" />
      <path d="M20 -4l8 -10v16l-8 10z" />
      <path fill="none" d="M-22 1h14m-4 -3l4 3l-4 3M14 7h-14m4 -3l-4 3l4 3" />
    </g>
  );
  if (kind === 'server') return (
    <g {...line} fill={fill}>
      <rect x="-14" y="-20" width="28" height="38" rx="3" />
      <path fill="none" d="M-9 -12h18M-9 -5h18M-9 2h18" />
      <circle cx="0" cy="11" r="2.2" fill={stroke} />
    </g>
  );
  if (kind === 'cloud') return <path {...line} fill={fill} d="M-24 12c-9 0-11-13-2-15c0-10 13-14 19-7c6-8 20-5 20 5c10-1 13 17 1 17z" />;
  return (
    <g {...line} fill={fill}>
      <rect x="-19" y="-18" width="38" height="25" rx="3" />
      <rect x="-14" y="-13" width="28" height="15" rx="1" fill="rgb(var(--ink-900))" />
      <path d="M-6 7h12l2 7h-16zM-13 17h26" />
    </g>
  );
}
