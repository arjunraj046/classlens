import crypto from 'node:crypto';
import { env } from '../config/env.js';

// If APP_PASSWORD is set, requests must send it in the "x-app-password" header.
// If it isn't set, the app is open and this middleware does nothing.

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest();
}

export function requireAppPassword(req, res, next) {
  if (!env.APP_PASSWORD) return next();

  const provided = req.get('x-app-password') ?? '';
  // Compare hashes so timingSafeEqual gets equal-length buffers.
  const ok = crypto.timingSafeEqual(sha256(provided), sha256(env.APP_PASSWORD));

  if (!ok) {
    return res.status(401).json({ error: 'Invalid or missing app password.' });
  }
  next();
}
