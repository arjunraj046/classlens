import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ChevronRight, History, Loader2, Search, X } from 'lucide-react';
import { getAssessments } from '../api.js';
import { useApp } from '../AppContext.jsx';
import { describeError } from '../lib/errors.js';
import { formatDate, formatDuration } from '../lib/format.js';
import { labelStyle } from '../lib/labels.js';
import ErrorAlert from '../components/ErrorAlert.jsx';

const LABEL_FILTERS = ['Excellent', 'Good', 'Average', 'Poor'];
const EMPTY_FILTERS = { search: '', label: '', from: '', to: '' };

export default function HistoryPage() {
  const { config, password, handleUnauthorized } = useApp();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [search, setSearch] = useState(''); // what's typed; applied after a short pause
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  // Apply the search text 300 ms after typing stops.
  useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => ({ ...f, search: search.trim() })), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getAssessments(password, filters)
      .then((data) => !cancelled && setItems(data))
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) return handleUnauthorized();
        setError(describeError(err, config));
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [filters, password, config, handleUnauthorized]);

  const filtered = Boolean(filters.search || filters.label || filters.from || filters.to);
  const update = (patch) => setFilters((f) => ({ ...f, ...patch }));
  const clear = () => {
    setSearch('');
    setFilters(EMPTY_FILTERS);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">History</h1>
        <p className="mt-1 text-slate-600">Saved assessments, newest first. Results are kept for 30 days.</p>
      </div>

      {/* Search and filters */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by class name or ID (e.g. B552)"
            aria-label="Search by class name or ID"
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
          />
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by rating">
            <FilterChip active={!filters.label} onClick={() => update({ label: '' })}>
              All ratings
            </FilterChip>
            {LABEL_FILTERS.map((label) => (
              <FilterChip key={label} active={filters.label === label} onClick={() => update({ label })}>
                <span className={`h-2 w-2 rounded-full ${labelStyle(label).dot}`} />
                {label}
              </FilterChip>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1.5 text-slate-600">
              From
              <input
                type="date"
                value={filters.from}
                max={filters.to || undefined}
                onChange={(e) => update({ from: e.target.value })}
                className="rounded-md border border-slate-300 px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-1.5 text-slate-600">
              To
              <input
                type="date"
                value={filters.to}
                min={filters.from || undefined}
                onChange={(e) => update({ to: e.target.value })}
                className="rounded-md border border-slate-300 px-2 py-1"
              />
            </label>
            {filtered && (
              <button
                onClick={clear}
                className="flex items-center gap-1 rounded-md px-2 py-1 font-medium text-slate-600 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" /> Clear
              </button>
            )}
          </div>
        </div>
      </section>

      {error && <ErrorAlert>{error}</ErrorAlert>}

      {!items && !error && (
        <p className="flex items-center gap-2 text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      )}

      {items && (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {items.length === 50 ? 'Showing the latest 50 matches' : `${items.length} assessment${items.length === 1 ? '' : 's'}`}
          {filtered ? ' matching your filters' : ''}
        </p>
      )}

      {items?.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <History className="mx-auto h-8 w-8 text-slate-300" />
          {filtered ? (
            <>
              <p className="mt-3 font-medium">No assessments match these filters</p>
              <button onClick={clear} className="mt-1 text-sm font-medium text-indigo-600 hover:underline">
                Clear filters
              </button>
            </>
          ) : (
            <>
              <p className="mt-3 font-medium">No assessments yet</p>
              <Link to="/" className="mt-1 inline-block text-sm font-medium text-indigo-600 hover:underline">
                Assess your first class
              </Link>
            </>
          )}
        </div>
      )}

      {items?.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                to={`/assessment/${item.id}`}
                className="flex items-center gap-4 px-4 py-3.5 hover:bg-slate-50 sm:px-5"
              >
                <span
                  className={`w-24 shrink-0 rounded-md px-2 py-1 text-center text-sm font-semibold ${labelStyle(item.label).badge}`}
                >
                  {item.label}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium text-slate-900">{item.classTitle || 'Untitled class'}</span>
                    {item.classId && (
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                        {item.classId}
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-sm text-slate-500">
                    {formatDate(item.createdAt)}
                    {item.durationSeconds ? ` · ${formatDuration(item.durationSeconds)} recording` : ''}
                  </span>
                </span>
                <span className="w-16 shrink-0 text-right font-semibold tabular-nums">
                  {Math.round(item.scoreOutOf100)}
                  <span className="text-sm font-normal text-slate-400">/100</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FilterChip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
        active
          ? 'border-indigo-600 bg-indigo-600 text-white'
          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  );
}
