import { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  children: ReactNode;
}

const variants: Record<Variant, string> = {
  primary: 'border-transparent bg-brand-500 text-onbrand hover:bg-brand-400',
  secondary: 'border-ink-600 bg-ink-800 text-slate-100 hover:border-ink-500 hover:bg-ink-700',
  ghost: 'border-ink-600 bg-transparent text-slate-200 hover:border-ink-500 hover:text-fg',
  danger: 'border-transparent bg-red-600 text-[#fff] hover:brightness-110',
};
const base = 'inline-flex min-h-[40px] items-center justify-center rounded-lg border px-4 py-2 text-sm font-medium transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50';

/** The same look for links that act as buttons. */
export const buttonClass = (variant: Variant = 'primary') => `${base} ${variants[variant]}`;

export function Button({ variant = 'primary', className = '', children, ...props }: Props) {
  return <button className={`${buttonClass(variant)} ${className}`} {...props}>{children}</button>;
}
