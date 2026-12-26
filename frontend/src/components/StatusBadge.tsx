import { ReactNode } from 'react';

const tones = {
  ok: 'bg-ok-500/15 text-ok-300',
  bad: 'bg-red-500/15 text-red-300',
  warn: 'bg-amber-500/15 text-amber-300',
  info: 'bg-brand-500/15 text-brand-300',
  quiet: 'bg-ink-700 text-slate-300',
};

export function Chip({ tone, children }: { tone: keyof typeof tones; children: ReactNode }) {
  return <span className={`inline-flex whitespace-nowrap rounded px-2 py-0.5 font-mono text-xs ${tones[tone]}`}>{children}</span>;
}

export function StatusBadge({ passed }: { passed: boolean | null }) {
  if (passed === null) return <span className="text-slate-500">—</span>;
  return <Chip tone={passed ? 'ok' : 'bad'}>{passed ? 'passed' : 'failed'}</Chip>;
}

export function ModeBadge({ mode }: { mode: 'MOCK' | 'PRACTICE' }) {
  return <Chip tone={mode === 'MOCK' ? 'info' : 'quiet'}>{mode === 'MOCK' ? 'mock' : 'practice'}</Chip>;
}
