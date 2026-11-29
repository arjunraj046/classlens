import { Link, NavLink } from 'react-router';
import { Aperture, Lock } from 'lucide-react';
import { useApp } from '../AppContext.jsx';

function navClass({ isActive }) {
  return `rounded-md px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;
}

export default function Layout({ children }) {
  const { config, signOut } = useApp();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="flex items-center gap-2">
            <Aperture className="h-6 w-6 text-indigo-600" />
            <span className="text-lg font-semibold tracking-tight">ClassLens</span>
          </Link>

          <nav className="flex items-center gap-1">
            <NavLink to="/" end className={navClass}>
              Assess
            </NavLink>
            {config.historyEnabled && (
              <NavLink to="/history" className={navClass}>
                History
              </NavLink>
            )}
            {config.passwordRequired && (
              <button
                onClick={signOut}
                title="Lock"
                className="ml-1 rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <Lock className="h-4 w-4" />
                <span className="sr-only">Lock</span>
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <p className="mx-auto max-w-5xl px-4 py-4 text-xs text-slate-500">
          Recordings are processed temporarily and deleted straight away. They are never stored.
        </p>
      </footer>
    </div>
  );
}
