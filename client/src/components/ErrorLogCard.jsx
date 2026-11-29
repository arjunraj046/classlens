import { useId, useState } from 'react';
import { ChevronDown, CircleHelp, Lightbulb, Wrench } from 'lucide-react';
import { formatDate } from '../lib/format.js';
import { STAGES } from './ProgressStages.jsx';

const STAGE_LABELS = {
  ...Object.fromEntries(STAGES.map((s) => [s.key, s.label])),
  saving: 'Saving result',
};

/** One failed assessment: a summary row that expands into a full explanation. */
export default function ErrorLogCard({ entry }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const explanation = entry.explanation ?? {};
  const stage = STAGE_LABELS[entry.stage] ?? entry.stage ?? 'Unknown stage';

  return (
    <li className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-start gap-3 p-4 text-left hover:bg-slate-50"
      >
        <ChevronDown
          className={`mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge status={entry.status} />
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
              {stage}
              {entry.stageDetail ? ` · ${entry.stageDetail}` : ''}
            </span>
            <span className="ml-auto text-slate-500">{formatDate(entry.createdAt)}</span>
          </div>
          <p className="mt-2 font-semibold text-slate-900">{explanation.title ?? entry.errorName}</p>
          {(entry.classTitle || entry.classId) && (
            <p className="text-sm text-slate-600">
              {entry.classTitle}
              {entry.classId && <span className="ml-1.5 text-slate-400">{entry.classId}</span>}
            </p>
          )}
          {!open && <p className="mt-0.5 truncate text-sm text-slate-500">{explanation.what ?? entry.message}</p>}
        </div>
      </button>

      {open && (
        <div id={panelId} className="space-y-5 border-t border-slate-100 px-4 pb-5 pt-4 sm:pl-11">
          <Section icon={<CircleHelp className="h-4 w-4 text-slate-500" />} title="What happened">
            {explanation.what}
          </Section>
          <Section icon={<Lightbulb className="h-4 w-4 text-amber-500" />} title="Likely cause">
            {explanation.cause}
          </Section>
          <Section icon={<Wrench className="h-4 w-4 text-indigo-600" />} title="What to do">
            {explanation.action}
          </Section>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Technical details</h3>
            <dl className="grid gap-x-6 gap-y-2 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-[max-content_1fr]">
              <Detail label="Error">
                <span className="break-words font-mono text-xs">
                  {entry.errorName}: {entry.message}
                </span>
              </Detail>
              <Detail label="Stage">
                {stage}
                {entry.stageDetail ? ` (${entry.stageDetail})` : ''}
              </Detail>
              <Detail label="Status">{entry.status ?? '–'}</Detail>
              <Detail label="Shown to user">{entry.userMessage ?? '–'}</Detail>
              <Detail label="File size">{entry.fileSizeMb != null ? `${entry.fileSizeMb} MB` : '–'}</Detail>
              <Detail label="Failed after">
                {entry.secondsBeforeFailure != null ? `${entry.secondsBeforeFailure} s` : '–'}
              </Detail>
              <Detail label="AI model">{entry.model ?? '–'}</Detail>
              <Detail label="Time">{formatDate(entry.createdAt)}</Detail>
              <Detail label="Log ID">
                <span className="font-mono text-xs">{entry.id}</span>
              </Detail>
            </dl>
          </div>
        </div>
      )}
    </li>
  );
}

function Section({ icon, title, children }) {
  return (
    <div className="flex gap-3">
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div>
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <p className="mt-0.5 text-sm leading-relaxed text-slate-700">{children}</p>
      </div>
    </div>
  );
}

function Detail({ label, children }) {
  return (
    <>
      <dt className="font-medium text-slate-500">{label}</dt>
      <dd className="min-w-0 text-slate-800">{children}</dd>
    </>
  );
}

function StatusBadge({ status }) {
  if (status === 429) {
    return <span className="rounded-md bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">AI busy (429)</span>;
  }
  return (
    <span className="rounded-md bg-red-100 px-2 py-0.5 font-semibold text-red-700">
      Failed{status ? ` (${status})` : ''}
    </span>
  );
}
