import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, FileVideo, RotateCcw, X } from 'lucide-react';
import { uploadForAssessment } from '../api.js';
import { useApp } from '../AppContext.jsx';
import { describeError } from '../lib/errors.js';
import { formatBytes } from '../lib/format.js';
import Dropzone from '../components/Dropzone.jsx';
import ErrorAlert from '../components/ErrorAlert.jsx';
import ProgressStages from '../components/ProgressStages.jsx';
import ResultView from '../components/ResultView.jsx';

export default function UploadPage() {
  const { config, password, handleUnauthorized } = useApp();
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | working | done
  const [stage, setStage] = useState('uploading');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  // Warn before closing the tab mid-assessment.
  useEffect(() => {
    if (status !== 'working') return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status]);

  function selectFile(selected) {
    setError(null);
    const ext = `.${selected.name.split('.').pop()}`.toLowerCase();
    if (!config.acceptedExtensions.includes(ext)) {
      setError(describeError({ status: 415 }, config));
      return;
    }
    if (selected.size > config.maxUploadMb * 1024 * 1024) {
      setError(describeError({ status: 413 }, config));
      return;
    }
    setFile(selected);
  }

  async function assess() {
    setStatus('working');
    setStage('uploading');
    setUploadProgress(0);
    setError(null);
    try {
      const data = await uploadForAssessment(file, password, {
        onUploadProgress: setUploadProgress,
        onStage: setStage,
      });
      setResult(data);
      setStatus('done');
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
        return;
      }
      setError(describeError(err, config));
      setStatus('idle');
    }
  }

  function reset() {
    setFile(null);
    setResult(null);
    setError(null);
    setStatus('idle');
  }

  if (status === 'done' && result) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold tracking-tight">Assessment result</h1>
          <button
            onClick={reset}
            className="flex w-fit items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" /> Assess another class
          </button>
        </div>
        <SavedNotice id={result.id} historyEnabled={config.historyEnabled} />
        <ResultView result={result} rubric={config.rubric} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Assess a class</h1>
        <p className="mt-1 text-slate-600">
          Upload a recorded online class. ClassLens rates it Poor, Average, Good or Excellent and shows the
          evidence behind the rating.
        </p>
      </div>

      {error && <ErrorAlert>{error}</ErrorAlert>}

      {status === 'working' ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="mb-5 flex items-center gap-2 text-sm text-slate-500">
            <FileVideo className="h-4 w-4" />
            <span className="truncate">{file.name}</span>
          </p>
          <ProgressStages stage={stage} uploadProgress={uploadProgress} />
        </section>
      ) : file ? (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-indigo-50 p-2.5">
              <FileVideo className="h-5 w-5 text-indigo-600" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{file.name}</p>
              <p className="text-sm text-slate-500">{formatBytes(file.size)}</p>
            </div>
            <button
              onClick={() => setFile(null)}
              title="Remove file"
              className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
              <span className="sr-only">Remove file</span>
            </button>
          </div>
          <button
            onClick={assess}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white hover:bg-indigo-700"
          >
            Assess class
          </button>
        </section>
      ) : (
        <Dropzone
          acceptedExtensions={config.acceptedExtensions}
          maxUploadMb={config.maxUploadMb}
          onFile={selectFile}
        />
      )}
    </div>
  );
}

function SavedNotice({ id, historyEnabled }) {
  if (id) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <CheckCircle2 className="h-4 w-4 text-green-600" />
        Saved to history for 30 days.
        <Link to={`/assessment/${id}`} className="font-medium text-indigo-600 hover:underline">
          Permanent link
        </Link>
      </p>
    );
  }
  return (
    <p className="text-sm text-slate-500">
      {historyEnabled
        ? 'This result could not be saved to history. Copy anything you need before leaving the page.'
        : 'History is disabled, so this result is not saved. Copy anything you need before leaving the page.'}
    </p>
  );
}
