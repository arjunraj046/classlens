import crypto from 'node:crypto';
import { env } from '../config/env.js';

// If APP_PASSWORD is set, requests must send it in the "x-app-password" header.
// If it isn't set, the app is open and this middleware does nothing.
//
// Brute-force guard: after MAX_FAILURES wrong passwords from one IP address within
// WINDOW_MS, that address gets 429 until the window ends. Kept in memory; a
// restart clears it, which is fine for a single small server.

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

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest();
}

export function requireAppPassword(req, res, next) {
  if (!env.APP_PASSWORD) return next();

  const now = Date.now();
  const entry = failures.get(req.ip);
  if (entry && now <= entry.resetAt && entry.count >= MAX_FAILURES) {
    const minutes = Math.ceil((entry.resetAt - now) / 60000);
    return res.status(429).json({
      error: `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
    });
  }

  const provided = req.get('x-app-password') ?? '';
  // Compare hashes so timingSafeEqual gets equal-length buffers.
  const ok = crypto.timingSafeEqual(sha256(provided), sha256(env.APP_PASSWORD));

  if (!ok) {
    if (!entry || now > entry.resetAt) {
      failures.set(req.ip, { count: 1, resetAt: now + WINDOW_MS });
    } else {
      entry.count += 1;
    }
    return res.status(401).json({ error: 'Invalid or missing app password.' });
  }

  failures.delete(req.ip);
  next();
}
