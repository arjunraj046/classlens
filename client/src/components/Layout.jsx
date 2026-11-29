import { Link, NavLink, useLocation } from 'react-router';
import { Aperture, CheckCircle2, History, Loader2, Lock, ScrollText, Upload } from 'lucide-react';
import { useApp } from '../AppContext.jsx';
import { useAssessmentJob } from '../AssessmentJob.jsx';
import { STAGES } from './ProgressStages.jsx';

const NAV_ITEMS = [
  { to: '/', label: 'Assess', icon: Upload, end: true },
  { to: '/history', label: 'History', icon: History, needsDb: true },
  { to: '/logs', label: 'Error log', icon: ScrollText, needsDb: true },
];

export default function Layout({ children }) {
  const { config, signOut } = useApp();
  const items = NAV_ITEMS.filter((item) => !item.needsDb || config.historyEnabled);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Side panel (desktop) */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-slate-200 bg-white md:flex">
        <Link to="/" className="flex items-center gap-2 px-5 py-5">
          <Aperture className="h-6 w-6 text-indigo-600" />
          <span className="text-lg font-semibold tracking-tight">ClassLens</span>
        </Link>

        <nav className="flex-1 space-y-1 px-3">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="space-y-3 border-t border-slate-200 px-5 py-4">
          {config.passwordRequired && (
            <button
              onClick={signOut}
              className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              <Lock className="h-4 w-4" /> Lock
            </button>
          )}
          <p className="text-xs leading-relaxed text-slate-500">
            Recordings are processed temporarily and deleted straight away. They are never stored.
          </p>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col md:pl-60">
        {/* Top bar (mobile) */}
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur md:hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <Link to="/" className="flex items-center gap-2">
              <Aperture className="h-6 w-6 text-indigo-600" />
              <span className="text-lg font-semibold tracking-tight">ClassLens</span>
            </Link>
            {config.passwordRequired && (
              <button onClick={signOut} title="Lock" className="rounded-md p-2 text-slate-500 hover:bg-slate-100">
                <Lock className="h-4 w-4" />
                <span className="sr-only">Lock</span>
              </button>
            )}
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2">
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${
                    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'
                  }`
                }
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </header>

        <JobBanner />

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 md:px-8">{children}</main>
      </div>
    </div>
  );
}

/** On other pages, shows that an assessment is running or finished, with a link back to it. */
function JobBanner() {
  const job = useAssessmentJob();
  const { pathname } = useLocation();

  if (pathname === '/' || (job.status !== 'working' && job.status !== 'done')) return null;

  const working = job.status === 'working';
  const stageLabel = STAGES.find((s) => s.key === job.stage)?.label ?? 'Working';
  const progress =
    job.stage === 'uploading'
      ? ` ${Math.round(job.uploadProgress * 100)}%`
      : job.stageDetail
        ? ` (${job.stageDetail})`
        : '';

  return (
    <Link
      to="/"
      className={`block border-b text-sm font-medium ${
        working
          ? 'border-indigo-100 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
          : 'border-green-100 bg-green-50 text-green-800 hover:bg-green-100'
      }`}
    >
      <span className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2 md:px-8">
        {working ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0" />
        )}
        <span className="truncate">
          {working ? `Assessment in progress: ${stageLabel}${progress}` : 'Assessment ready'}
        </span>
        <span className="ml-auto shrink-0 underline">{working ? 'View progress' : 'View result'}</span>
      </span>
    </Link>
  );
}
