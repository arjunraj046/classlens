import { Link } from 'react-router';
import { CheckCircle2, FileVideo, RotateCcw, X } from 'lucide-react';
import { useApp } from '../AppContext.jsx';
import { useAssessmentJob } from '../AssessmentJob.jsx';
import { formatBytes } from '../lib/format.js';
import Dropzone from '../components/Dropzone.jsx';
import ErrorAlert from '../components/ErrorAlert.jsx';
import ProgressStages from '../components/ProgressStages.jsx';
import ResultView from '../components/ResultView.jsx';

export default function UploadPage() {
  const { config } = useApp();
  const job = useAssessmentJob();

  if (job.status === 'done' && job.result) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold tracking-tight">Assessment result</h1>
          <button
            onClick={job.reset}
            className="flex w-fit items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" /> Assess another class
          </button>
        </div>
        <SavedNotice id={job.result.id} historyEnabled={config.historyEnabled} />
        <ResultView result={job.result} rubric={config.rubric} />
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

      {job.error && <ErrorAlert>{job.error}</ErrorAlert>}

      {job.status === 'working' ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-semibold">
                {job.classTitle}
                {job.classId && <span className="ml-2 font-normal text-slate-500">{job.classId}</span>}
              </p>
              <p className="flex min-w-0 items-center gap-2 text-sm text-slate-500">
                <FileVideo className="h-4 w-4 shrink-0" />
                <span className="truncate">{job.file.name}</span>
              </p>
            </div>
            <button
              onClick={job.cancel}
              className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
          <ProgressStages stage={job.stage} detail={job.stageDetail} uploadProgress={job.uploadProgress} />
          <p className="mt-5 text-xs text-slate-500">
            You can switch to other pages in ClassLens; the assessment keeps running. Closing or refreshing this tab
            stops it.
          </p>
        </section>
      ) : job.file ? (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-indigo-50 p-2.5">
              <FileVideo className="h-5 w-5 text-indigo-600" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{job.file.name}</p>
              <p className="text-sm text-slate-500">{formatBytes(job.file.size)}</p>
            </div>
            <button
              onClick={job.removeFile}
              title="Remove file"
              className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
              <span className="sr-only">Remove file</span>
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (job.classTitle.trim()) job.start();
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
              <Field
                id="classTitle"
                label="Class name"
                required
                maxLength={120}
                value={job.classTitle}
                onChange={job.setClassTitle}
                placeholder="e.g. Beginner – Arabian mate"
              />
              <Field
                id="classId"
                label="Class / batch ID"
                maxLength={40}
                value={job.classId}
                onChange={job.setClassId}
                placeholder="e.g. B552"
              />
            </div>
            <p className="text-xs text-slate-500">
              Used to find this assessment in History. Don’t include children’s names.
            </p>
            <button
              type="submit"
              disabled={!job.classTitle.trim()}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Assess class
            </button>
          </form>
        </section>
      ) : (
        <Dropzone
          acceptedExtensions={config.acceptedExtensions}
          maxUploadMb={config.maxUploadMb}
          onFile={job.selectFile}
        />
      )}
    </div>
  );
}

function Field({ id, label, required, value, onChange, ...props }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
        {label}
        {required ? <span className="text-red-600"> *</span> : <span className="font-normal text-slate-400"> (optional)</span>}
      </label>
      <input
        id={id}
        type="text"
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
        {...props}
      />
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
