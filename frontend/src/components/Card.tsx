import { ReactNode } from 'react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`bg-ink-800 border border-ink-600 rounded-xl shadow-lg shadow-black/20 ${className}`}>
      {children}
    </div>
  );
}
