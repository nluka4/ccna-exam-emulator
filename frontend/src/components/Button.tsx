import { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  children: ReactNode;
}

const variants: Record<Variant, string> = {
  primary: 'bg-brand-500 text-onbrand hover:bg-brand-400 border border-brand-400/60',
  secondary: 'bg-ink-700 text-slate-100 hover:bg-ink-600 border border-ink-500',
  ghost: 'bg-transparent text-slate-200 hover:bg-ink-700 border border-ink-600',
  danger: 'bg-red-600 text-[#fff] hover:bg-red-500 border border-red-500',
};

export function Button({ variant = 'primary', className = '', children, ...props }: Props) {
  return (
    <button
      className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
