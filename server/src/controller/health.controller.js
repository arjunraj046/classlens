import { getDbStatus } from '../config/db.config.js';
import { responseSuccess } from '../helper/response.helper.js';

// GET /api/health (public): used by Docker's health check.
export function healthCheck(req, res) {
  responseSuccess(res, { status: 'ok', db: getDbStatus() });
}
