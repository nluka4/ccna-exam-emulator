import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ThemeToggle } from '../components/ThemeToggle';

const nav = [{ to: '/', label: 'Dashboard' }, { to: '/labs', label: 'Labs' }, { to: '/questions', label: 'Questions' }, { to: '/statistics', label: 'Statistics' }, { to: '/import', label: 'Import' }];

export function MainLayout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  const link = ({ isActive }: { isActive: boolean }) => `text-[15px] font-medium transition ${isActive ? 'text-fg underline decoration-brand-400 decoration-2 underline-offset-8' : 'text-slate-400 hover:text-fg'}`;
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-ink-700 bg-ink-950/90 backdrop-blur-xl" onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}>
        <div className="mx-auto grid h-[var(--nav)] max-w-7xl grid-cols-[1fr_auto] items-center gap-6 px-4 sm:px-6 lg:grid-cols-[1fr_auto_1fr] lg:px-8">
          <Link to="/" className="flex items-center gap-2.5 text-lg font-medium tracking-tight text-fg">
            <svg viewBox="0 0 24 24" width="22" height="22" className="shrink-0 text-brand-400" aria-hidden><path fill="currentColor" fillRule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 5.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z" /></svg>
            CCNA Simulator
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-7 lg:flex">{nav.map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={link}>{item.label}</NavLink>)}</nav>
          <div className="flex items-center justify-end gap-2">
            <ThemeToggle />
            <NavLink to="/mock" className="hidden h-10 items-center rounded-lg bg-brand-500 px-5 text-[15px] font-medium text-onbrand transition hover:bg-brand-400 sm:inline-flex">Mock exam</NavLink>
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="mobile-menu" className="h-10 rounded-lg border border-ink-600 px-3 text-sm font-medium text-slate-200 lg:hidden">{open ? 'Close' : 'Menu'}</button>
          </div>
        </div>
        {open && <nav id="mobile-menu" aria-label="Main" className="border-t border-ink-700 px-4 py-2 sm:px-6 lg:hidden">{[{ to: '/mock', label: 'Mock exam' }, ...nav].map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => `block border-b border-ink-700 py-3 text-base font-medium last:border-b-0 ${isActive ? 'text-brand-400' : 'text-slate-200'}`}>{item.label}</NavLink>)}</nav>}
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12"><Outlet /></main>
    </div>
  );
}
