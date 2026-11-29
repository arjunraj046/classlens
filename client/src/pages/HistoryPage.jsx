import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ChevronRight, History, Loader2 } from 'lucide-react';
import { getAssessments } from '../api.js';
import { useApp } from '../AppContext.jsx';
import { describeError } from '../lib/errors.js';
import { formatDate } from '../lib/format.js';
import { labelStyle } from '../lib/labels.js';
import ErrorAlert from '../components/ErrorAlert.jsx';

export default function HistoryPage() {
  const { config, password, handleUnauthorized } = useApp();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getAssessments(password)
      .then((data) => !cancelled && setItems(data))
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) return handleUnauthorized();
        setError(describeError(err, config));
      });
    return () => {
      cancelled = true;
    };
  }, [password, config, handleUnauthorized]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">History</h1>
        <p className="mt-1 text-slate-600">The 20 most recent assessments. Results are kept for 30 days.</p>
      </div>

      {error && <ErrorAlert>{error}</ErrorAlert>}

      {!items && !error && (
        <p className="flex items-center gap-2 text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      )}

      {items?.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <History className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 font-medium">No assessments yet</p>
          <Link to="/" className="mt-1 inline-block text-sm font-medium text-indigo-600 hover:underline">
            Assess your first class
          </Link>
        </div>
      )}

      {items?.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                to={`/assessment/${item.id}`}
                className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50"
              >
                <span
                  className={`w-24 shrink-0 rounded-md px-2 py-1 text-center text-sm font-semibold ${labelStyle(item.label).badge}`}
                >
                  {item.label}
                </span>
                <span className="w-16 shrink-0 font-semibold tabular-nums">
                  {Math.round(item.scoreOutOf100)}
                  <span className="text-sm font-normal text-slate-400">/100</span>
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-slate-500">{formatDate(item.createdAt)}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
