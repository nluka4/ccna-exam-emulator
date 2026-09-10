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
    </div>
  );
}
