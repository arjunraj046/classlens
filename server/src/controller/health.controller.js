import { getDbStatus } from '../config/db.config.js';
import { responseSuccess } from '../helper/response.helper.js';

export function healthCheck(req, res) {
  responseSuccess(res, { status: 'ok', db: getDbStatus() });
}
