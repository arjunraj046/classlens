import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { getAssessment } from '../api.js';
import { useApp } from '../AppContext.jsx';
import { describeError } from '../lib/errors.js';
import ErrorAlert from '../components/ErrorAlert.jsx';
import ResultView from '../components/ResultView.jsx';

export default function AssessmentPage() {
  const { id } = useParams();
  const { config, password, handleUnauthorized } = useApp();
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setError(null);
    getAssessment(id, password)
      .then((data) => !cancelled && setResult(data))
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) return handleUnauthorized();
        setError(
          err.status === 404
            ? 'This assessment was not found. It may have expired: results are kept for 30 days.'
            : describeError(err, config),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [id, password, config, handleUnauthorized]);

  return (
    <div className="space-y-6">
      {config.historyEnabled && (
        <Link
          to="/history"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to history
        </Link>
      )}

      {error && <ErrorAlert>{error}</ErrorAlert>}

      {!result && !error && (
        <p className="flex items-center gap-2 text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading assessment…
        </p>
      )}

      {result && <ResultView result={result} rubric={config.rubric} />}
    </div>
  );
}
