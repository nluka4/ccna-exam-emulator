import { ThemeToggle } from '../components/ThemeToggle';
import { Link, NavLink, Outlet } from 'react-router-dom';

const nav = [{ to: '/', label: 'Dashboard' }, { to: '/mock', label: 'Mock Exam' }, { to: '/labs', label: 'Labs' }, { to: '/questions', label: 'Questions' }, { to: '/import', label: 'Import' }, { to: '/statistics', label: 'Statistics' }];

export function MainLayout() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-ink-700/80 bg-ink-950/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-4 py-3 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl border border-brand-500/30 bg-brand-500/10 font-medium tracking-display text-brand-400">N</span><div><div className="font-semibold text-fg">CCNA Exam Simulator</div><div className="hidden text-[11px] text-slate-500 sm:block">Personal study environment</div></div></Link>
          <nav className="flex items-center gap-1 overflow-x-auto">{nav.map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => `rounded-lg px-3 py-2 text-sm transition ${isActive ? 'bg-ink-700 text-fg' : 'text-slate-400 hover:text-fg'}`}>{item.label}</NavLink>)}</nav><ThemeToggle />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><Outlet /></main>
    </div>
  );
}
