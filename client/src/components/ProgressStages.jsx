import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Loader2 } from 'lucide-react';
import { formatDuration } from '../lib/format.js';

export const STAGES = [
  { key: 'uploading', label: 'Uploading' },
  { key: 'extracting', label: 'Extracting audio' },
  {
    key: 'analysing',
    label: 'Analysing with AI',
    hint: 'Long classes are analysed in parts of about 15 minutes; allow 1–2 minutes per part.',
  },
  { key: 'scoring', label: 'Scoring' },
];

/** Shows each stage as done / in progress / waiting. Only the upload has a percentage (real bytes sent). */
export default function ProgressStages({ stage, detail, uploadProgress }) {
  const currentIndex = STAGES.findIndex((s) => s.key === stage);

  return (
    <ol className="space-y-4" aria-live="polite">
      {STAGES.map((s, index) => {
        const state = index < currentIndex ? 'done' : index === currentIndex ? 'active' : 'waiting';
        return (
          <li key={s.key} className="flex gap-3">
            <StageIcon state={state} />
            <div className="min-w-0 flex-1">
              <p
                className={`font-medium ${
                  state === 'waiting' ? 'text-slate-400' : state === 'active' ? 'text-slate-900' : 'text-slate-600'
                }`}
              >
                {s.label}
                {s.key === 'uploading' && state === 'active' && (
                  <span className="ml-2 tabular-nums text-slate-500">{Math.round(uploadProgress * 100)}%</span>
                )}
                {state === 'active' && detail && (
                  <span className="ml-2 font-normal text-indigo-700">{detail}</span>
                )}
              </p>

              {s.key === 'uploading' && state === 'active' && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-[width] duration-200"
                    style={{ width: `${uploadProgress * 100}%` }}
                  />
                </div>
              )}

              {s.hint && state === 'active' && (
                <p className="mt-0.5 text-sm text-slate-500">
                  {s.hint} <ElapsedTime />
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function StageIcon({ state }) {
  if (state === 'done') return <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />;
  if (state === 'active') return <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-indigo-600" />;
  return <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-300" />;
}

/** Real time elapsed in the current stage. */
function ElapsedTime() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);

  return <span className="tabular-nums">Elapsed {formatDuration(seconds)}.</span>;
}
