import crypto from 'node:crypto';
import { CONFIG } from '../config/config.js';
import { responseError } from '../helper/response.helper.js';
import { clearFailures, lockoutMinutes, recordFailure } from './rateLimit.js';

// Requests must send the app password in the "x-app-password" header.
// APP_PASSWORD is required (config/config.js), so there is no open mode.
// Too many wrong passwords from one IP are blocked by middleware/rateLimit.js.

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest();
}

export function requireAppPassword(req, res, next) {
  const minutes = lockoutMinutes(req.ip);
  if (minutes) {
    return responseError(res, 429, `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`);
  }

  const provided = req.get('x-app-password') ?? '';
  // Compare hashes so timingSafeEqual gets equal-length buffers.
  const ok = crypto.timingSafeEqual(sha256(provided), sha256(CONFIG.APP_PASSWORD));

  if (!ok) {
    recordFailure(req.ip);
    return responseError(res, 401, 'Invalid or missing app password.');
  }

  clearFailures(req.ip);
  next();
}
