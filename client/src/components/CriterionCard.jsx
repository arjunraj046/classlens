import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { criterionLabel } from '../lib/format.js';
import { scoreBarColor } from '../lib/labels.js';

export default function CriterionCard({ criterion, rubric }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  const max = rubric?.scale?.max ?? 5;
  const observed = criterion.status !== 'not_observed' && typeof criterion.score === 'number';
  const fraction = observed ? Math.min(Math.max(criterion.score / max, 0), 1) : 0;
  const evidence = criterion.evidence ?? [];

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full flex-col gap-3 px-5 py-4 text-left sm:flex-row sm:items-center sm:justify-between"
      >
        <span className="flex items-center gap-2 font-medium">
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          />
          {criterionLabel(criterion.key, rubric)}
        </span>

        {observed ? (
          <span className="flex items-center gap-3 pl-6 sm:pl-0">
            <span className="h-2 w-full overflow-hidden rounded-full bg-slate-100 sm:w-40">
              <span
                className={`block h-full rounded-full ${scoreBarColor(fraction)}`}
                style={{ width: `${fraction * 100}%` }}
              />
            </span>
            <span className="w-12 shrink-0 text-right text-sm font-semibold tabular-nums">
              {criterion.score}/{max}
            </span>
          </span>
        ) : (
          <span className="ml-6 w-fit rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 sm:ml-0">
            Not observed
          </span>
        )}
      </button>

      {open && (
        <div id={panelId} className="space-y-4 border-t border-slate-100 px-5 py-4 text-sm">
          {criterion.rationale && <p className="leading-relaxed text-slate-700">{criterion.rationale}</p>}

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Evidence</h3>
            {evidence.length > 0 ? (
              <ul className="space-y-2">
                {evidence.map((item, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="h-fit shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                      {item.timestamp || '--:--'}
                    </span>
                    <span className="text-slate-700">{item.observation}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500">No evidence recorded.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
