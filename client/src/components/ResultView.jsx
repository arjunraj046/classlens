import { AlertTriangle, ThumbsUp, TrendingUp } from 'lucide-react';
import { coveragePercent, formatDate, formatDuration } from '../lib/format.js';
import { labelStyle } from '../lib/labels.js';
import CriterionCard from './CriterionCard.jsx';

export default function ResultView({ result, rubric }) {
  const style = labelStyle(result.label);
  const coverage = coveragePercent(result.coverage);
  const gates = result.gatesTriggered ?? [];
  const meta = [
    result.createdAt && formatDate(result.createdAt),
    result.durationSeconds ? `Recording ${formatDuration(result.durationSeconds)}` : null,
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Headline */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className={`h-1.5 ${style.bar}`} />
        <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {(result.classTitle || result.classId) && (
              <p className="mb-3 text-lg font-semibold text-slate-900">
                {result.classTitle || 'Untitled class'}
                {result.classId && (
                  <span className="ml-2 rounded-md bg-slate-100 px-2 py-0.5 align-middle text-sm font-medium text-slate-600">
                    {result.classId}
                  </span>
                )}
              </p>
            )}
            <p className="text-sm font-medium uppercase tracking-wide text-slate-500">Overall rating</p>
            <span
              className={`mt-2 inline-block rounded-lg px-4 py-1.5 text-3xl font-bold sm:text-4xl ${style.badge}`}
            >
              {result.label}
            </span>
            {meta.length > 0 && <p className="mt-3 text-sm text-slate-500">{meta.join(' · ')}</p>}
          </div>

          <div className="flex gap-8">
            <Stat value={Math.round(result.scoreOutOf100)} suffix="/100" label="Score" />
            {coverage !== null && (
              <Stat
                value={coverage}
                suffix="%"
                label="Coverage"
                title="Share of rubric criteria that could be observed in the recording"
              />
            )}
          </div>
        </div>

        {result.summary && (
          <p className="border-t border-slate-100 px-6 py-5 leading-relaxed text-slate-700">{result.summary}</p>
        )}
      </section>

      {/* Gate warning */}
      {gates.length > 0 && (
        <section
          role="alert"
          className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Rating limited by a quality gate</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
              {gates.map((gate) => (
                <li key={gate}>{gate}</li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Strengths and improvements */}
      <div className="grid gap-4 md:grid-cols-2">
        <ListCard
          title="Strengths"
          items={result.strengths}
          icon={<ThumbsUp className="h-4 w-4 text-green-600" />}
          empty="No particular strengths noted."
        />
        <ListCard
          title="Improvements"
          items={result.improvements}
          icon={<TrendingUp className="h-4 w-4 text-amber-600" />}
          empty="No improvements suggested."
        />
      </div>

      {/* Criteria */}
      {result.criteria?.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Criteria</h2>
          <div className="space-y-3">
            {result.criteria.map((criterion) => (
              <CriterionCard key={criterion.key} criterion={criterion} rubric={rubric} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({ value, suffix, label, title }) {
  return (
    <div title={title}>
      <p className="text-3xl font-bold tabular-nums sm:text-4xl">
        {value}
        <span className="text-lg font-medium text-slate-400">{suffix}</span>
      </p>
      <p className="text-sm text-slate-500">{label}</p>
    </div>
  );
}

function ListCard({ title, items = [], icon, empty }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-3 flex items-center gap-2 font-semibold">
        {icon}
        {title}
      </h2>
      {items.length > 0 ? (
        <ul className="space-y-2 text-sm leading-relaxed text-slate-700">
          {items.map((item, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
              {item}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">{empty}</p>
      )}
    </section>
  );
}
