import { getDbStatus } from '../config/db.js';
import { listRecentErrors } from '../services/errorLogService.js';

// GET /api/logs: the latest failed assessments (503 without a database).
export async function listErrors(req, res) {
  const status = getDbStatus();
  if (status !== 'connected') {
    return res.status(503).json({
      error:
        status === 'disabled'
          ? 'The error log is disabled: no database is configured (MONGODB_URI is not set).'
          : 'The error log is unavailable: the database could not be reached.',
    });
  }
  res.json(await listRecentErrors());
}
