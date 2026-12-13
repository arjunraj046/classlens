export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function formatDate(value) {
  return value ? dateFormatter.format(new Date(value)) : '';
}

export function formatDuration(totalSeconds) {
  if (!totalSeconds && totalSeconds !== 0) return '';
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.round(totalSeconds % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** Coverage is a 0-1 fraction; tolerate a 0-100 value too. */
export function coveragePercent(coverage) {
  if (typeof coverage !== 'number') return null;
  return Math.round(coverage <= 1 ? coverage * 100 : coverage);
}

export function formatExtensions(extensions = []) {
  return extensions.map((ext) => ext.replace('.', '').toUpperCase()).join(', ');
}

/** Human-readable label for a criterion key, using the rubric in settings.js when it knows the key. */
export function criterionLabel(key, rubric) {
  const match = rubric?.criteria?.find((c) => c.key === key);
  if (match) return match.label;
  const words = key.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
