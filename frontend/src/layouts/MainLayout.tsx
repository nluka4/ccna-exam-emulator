<<<<<<< HEAD
import { Link, Outlet, useLocation } from 'react-router-dom';

const navLinks = [
  { to: '/', label: 'Dashboard' },
  { to: '/questions', label: 'View All Questions' },
  { to: '/import', label: 'Import Questions' },
  { to: '/statistics', label: 'Statistics' },
];

export function MainLayout() {
  const location = useLocation();
  return (
    <div className="min-h-screen bg-ink-900">
      <header className="border-b border-ink-600 bg-ink-800/60 sticky top-0 z-40 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between flex-wrap gap-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold text-slate-100">
            <span className="h-8 w-8 rounded-lg bg-brand-500 flex items-center justify-center text-ink-900">C</span>
            CCNA Exam Simulator
          </Link>
          <nav className="flex gap-1 text-sm">
            {navLinks.map((link) => {
              const active = location.pathname === link.to;
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`px-3 py-2 rounded-lg transition-colors ${
                    active ? 'bg-brand-500 text-ink-900 font-semibold' : 'text-slate-300 hover:bg-ink-700'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-6 py-8">
        <Outlet />
      </main>
=======
import { Link, NavLink, Outlet } from 'react-router-dom';

const nav = [{ to: '/', label: 'Dashboard' }, { to: '/questions', label: 'Questions' }, { to: '/statistics', label: 'Statistics' }];

export function MainLayout() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-ink-700/80 bg-ink-950/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-4 py-3 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl border border-brand-500/30 bg-brand-500/10 font-black text-brand-400">N</span><div><div className="font-bold text-white">CCNA Exam Simulator</div><div className="hidden text-[11px] text-slate-500 sm:block">Personal study environment</div></div></Link>
          <nav className="flex items-center gap-1">{nav.map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => `rounded-lg px-3 py-2 text-sm transition ${isActive ? 'bg-ink-700 text-white' : 'text-slate-400 hover:text-white'}`}>{item.label}</NavLink>)}</nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><Outlet /></main>
>>>>>>> origin/main
    </div>
  );
}
