// Colour styles for each rating label.
export const LABEL_STYLES = {
  Excellent: { badge: 'bg-green-600 text-white', bar: 'bg-green-600', dot: 'bg-green-600' },
  Good: { badge: 'bg-green-300 text-green-950', bar: 'bg-green-400', dot: 'bg-green-400' },
  Average: { badge: 'bg-amber-400 text-amber-950', bar: 'bg-amber-400', dot: 'bg-amber-400' },
  Poor: { badge: 'bg-red-600 text-white', bar: 'bg-red-600', dot: 'bg-red-600' },
};

const FALLBACK = { badge: 'bg-slate-200 text-slate-800', bar: 'bg-slate-400', dot: 'bg-slate-400' };

export function labelStyle(label) {
  return LABEL_STYLES[label] ?? FALLBACK;
}

/** Bar colour for a criterion score, as a fraction of the scale maximum. */
export function scoreBarColor(fraction) {
  if (fraction >= 0.8) return 'bg-green-600';
  if (fraction >= 0.6) return 'bg-green-400';
  if (fraction >= 0.4) return 'bg-amber-400';
  return 'bg-red-500';
}
