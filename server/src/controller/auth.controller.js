import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { CONFIG } from '../config/config.js';
import { responseError, responseSuccess } from '../helper/response.helper.js';

// POST /api/auth/login  body: { "password": "..." }
//   correct password -> 200 { token }   (JWT, valid for 12 hours)
//   wrong password   -> 401
//   10 wrong passwords from one IP in 15 minutes -> 429 until the 15 minutes are over

const TOKEN_EXPIRES_IN = '12h';
const MAX_FAILURES = 10;
const BLOCK_MS = 15 * 60 * 1000;
const failures = new Map(); // ip -> { count, resetAt }

export function login(req, res) {
  const ip = req.ip;

  if (isBlocked(ip)) {
    return responseError(res, 429, 'Too many wrong passwords. Try again in 15 minutes.');
  }

  if (!isCorrectPassword(req.body?.password)) {
    countFailure(ip);
    return responseError(res, 401, 'Incorrect password.');
  }

  failures.delete(ip);
  const token = jwt.sign({}, CONFIG.JWT_SECRET, { algorithm: 'HS256', expiresIn: TOKEN_EXPIRES_IN });
  responseSuccess(res, { token });
}

// Compares in constant time, so response timing doesn't hint at the password.
// Both values are hashed first because timingSafeEqual needs equal lengths.
function isCorrectPassword(provided) {
  if (typeof provided !== 'string') return false;
  const hash = (value) => crypto.createHash('sha256').update(value).digest();
  return crypto.timingSafeEqual(hash(provided), hash(CONFIG.APP_PASSWORD));
}

function isBlocked(ip) {
  const entry = failures.get(ip);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    failures.delete(ip); // the 15 minutes are over
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

function countFailure(ip) {
  const entry = failures.get(ip);
  if (entry) entry.count += 1;
  else failures.set(ip, { count: 1, resetAt: Date.now() + BLOCK_MS });
}
