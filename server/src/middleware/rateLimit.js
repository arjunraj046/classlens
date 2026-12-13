// Brute-force guard for the app password, used by middleware/token.js.
//
// After MAX_FAILURES wrong passwords from one IP address within WINDOW_MS, that
// address is locked out until the window ends. Kept in memory; a restart clears it,
// which is fine for a single small server.

const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map(); // ip -> { count, resetAt }

// Forget expired entries so the map can't grow without limit.
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of failures) {
    if (now > entry.resetAt) failures.delete(ip);
  }
}, WINDOW_MS).unref();

/** Minutes left in this IP's lockout, or 0 if it is not locked out. */
export function lockoutMinutes(ip) {
  const entry = failures.get(ip);
  const now = Date.now();
  if (!entry || now > entry.resetAt || entry.count < MAX_FAILURES) return 0;
  return Math.ceil((entry.resetAt - now) / 60000);
}

/** Counts one wrong password; starts a new window if the last one has ended. */
export function recordFailure(ip) {
  const entry = failures.get(ip);
  const now = Date.now();
  if (!entry || now > entry.resetAt) {
    failures.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

/** A correct password clears the count for that IP. */
export function clearFailures(ip) {
  failures.delete(ip);
}
