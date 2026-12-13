import { explainError } from '../helper/errorExplainer.helper.js';
import { dbUnavailableMessage } from '../helper/helper.js';
import { responseError, responseSuccess } from '../helper/response.helper.js';
import { fetchRecentErrors } from '../middleware/fetchDB.js';

// GET /api/v1/logs: the latest failed assessments, each with a plain-language explanation.
export async function listErrors(req, res) {
  const unavailable = dbUnavailableMessage('The error log');
  if (unavailable) return responseError(res, 503, unavailable);

  const errors = await fetchRecentErrors();
  responseSuccess(res, errors.map((entry) => ({ ...entry, explanation: explainError(entry) })));
}
