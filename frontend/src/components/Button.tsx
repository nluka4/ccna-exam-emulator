import { ButtonHTMLAttributes, ReactNode } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  children: ReactNode;
}

const variantClasses: Record<string, string> = {
  primary: 'bg-brand-500 hover:bg-brand-400 text-ink-900 font-semibold',
  secondary: 'bg-ink-600 hover:bg-ink-500 text-slate-100 border border-ink-500',
  ghost: 'bg-transparent hover:bg-ink-700 text-slate-200 border border-ink-500',
  danger: 'bg-red-600 hover:bg-red-500 text-white',
};

export function Button({ variant = 'primary', className = '', children, ...rest }: ButtonProps) {
  return (
    <button
      className={`px-4 py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
