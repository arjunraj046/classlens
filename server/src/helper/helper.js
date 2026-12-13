import { getDbStatus } from '../config/db.config.js';

// Small helpers shared across the app.

/** Error the user can understand; err.userMessage is shown instead of the generic message. */
export function userError(message, userMessage) {
  const err = new Error(message);
  err.userMessage = userMessage;
  return err;
}

/** 754 -> "12:34", 3754 -> "1:02:34". */
export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${String(m).padStart(2, '0')}:${sec}`;
}

/** "12:34" or "1:02:34" -> seconds; null if the text is not a clock time. */
export function parseClock(text) {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(String(text).trim());
  if (!match) return null;
  const [, h = '0', m, s] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

/**
 * Message for a feature that needs MongoDB, or null if the database is connected.
 * feature: e.g. "Assessment history" or "The error log".
 */
export function dbUnavailableMessage(feature) {
  const status = getDbStatus();
  if (status === 'connected') return null;
  return status === 'disabled'
    ? `${feature} is disabled: no database is configured (MONGODB_URI is not set).`
    : `${feature} is unavailable: the database could not be reached.`;
}
