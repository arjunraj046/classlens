import jwt from 'jsonwebtoken';
import { CONFIG } from '../config/config.js';
import { responseError } from '../helper/response.helper.js';

// Checks the JWT on every protected request.
// The client gets the token from POST /api/auth/login and sends it as
//   Authorization: Bearer <token>
// Missing, invalid or expired token -> 401, and the client shows the password screen.

export function verifyToken(req, res, next) {
  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';

  try {
    jwt.verify(token, CONFIG.JWT_SECRET, { algorithms: ['HS256'] });
    next();
  } catch {
    responseError(res, 401, 'Please log in again.');
  }
}
