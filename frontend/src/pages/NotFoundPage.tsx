import { Link } from 'react-router-dom';
import { Card } from '../components/Card';

export function NotFoundPage() {
  return <div className="mx-auto max-w-xl py-20"><Card className="p-10 text-center"><div className="text-5xl font-medium tracking-display text-brand-400">404</div><h1 className="mt-3 text-xl font-semibold text-fg">Page not found</h1><p className="mt-2 text-sm text-slate-500">The route you opened does not exist.</p><Link to="/" className="mt-6 inline-block font-semibold text-brand-400 hover:text-brand-300">Return to dashboard →</Link></Card></div>;
}
