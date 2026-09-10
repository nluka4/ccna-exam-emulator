import { ReactNode } from 'react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
<<<<<<< HEAD
  return (
    <div className={`bg-ink-800 border border-ink-600 rounded-xl shadow-lg shadow-black/20 ${className}`}>
      {children}
    </div>
  );
=======
  return <div className={`rounded-2xl border border-ink-600 bg-ink-850/90 shadow-panel ${className}`}>{children}</div>;
>>>>>>> origin/main
}
