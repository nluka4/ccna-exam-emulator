import { ReactNode } from 'react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-ink-600 bg-ink-850/90 shadow-panel ${className}`}>{children}</div>;
}
