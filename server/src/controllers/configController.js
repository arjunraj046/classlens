import { env } from '../config/env.js';
import { isDbConnected } from '../config/db.js';
import { CRITERIA, CRITERION_SCALE } from '../config/rubric.js';
import { ACCEPTED_EXTENSIONS } from '../middleware/upload.js';

// GET /api/config (public): what the client needs before showing any screen.
export function getConfig(req, res) {
  res.json({
    passwordRequired: Boolean(env.APP_PASSWORD),
    historyEnabled: isDbConnected(),
    maxUploadMb: env.MAX_UPLOAD_MB,
    acceptedExtensions: ACCEPTED_EXTENSIONS,
    rubric: {
      scale: CRITERION_SCALE,
      criteria: CRITERIA.map(({ key, label }) => ({ key, label })),
    },
  });
}

// GET /api/auth/check (password-protected): lets the password screen verify a password.
export function checkAuth(req, res) {
  res.status(204).end();
}
