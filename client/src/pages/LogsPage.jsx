import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { getErrorLog } from '../api.js';
import { useApp } from '../AppContext.jsx';
import { describeError } from '../lib/errors.js';
import ErrorAlert from '../components/ErrorAlert.jsx';
import ErrorLogCard from '../components/ErrorLogCard.jsx';

export default function LogsPage() {
  const { config, password, handleUnauthorized } = useApp();
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setEntries(await getErrorLog(password));
    } catch (err) {
      if (err.status === 401) return handleUnauthorized();
      setError(describeError(err, config));
    } finally {
      setLoading(false);
    }
  }, [password, config, handleUnauthorized]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Error log</h1>
          <p className="mt-1 text-slate-600">
            Assessments that failed, newest first. Click an entry to see what happened and what to do. Kept for 30
            days; filenames, recordings and transcripts are never logged.
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="flex w-fit shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {error && <ErrorAlert>{error}</ErrorAlert>}

      {!entries && !error && (
        <p className="flex items-center gap-2 text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      )}

      {entries?.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-green-500" />
          <p className="mt-3 font-medium">No errors recorded</p>
          <p className="mt-1 text-sm text-slate-500">Failed assessments will appear here.</p>
        </div>
      )}

      {entries?.length > 0 && (
        <ul className="space-y-3">
          {entries.map((entry) => (
            <ErrorLogCard key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
    </div>
  );
}
