import { dbUnavailableMessage } from '../helper/helper.js';
import { responseError, responseSuccess } from '../helper/response.helper.js';
import { fetchAssessmentById, fetchAssessments } from '../middleware/fetchDB.js';

// GET /api/v1/assessments?search=&label=&from=&to=
// Filters were checked by validateAssessmentListQuery (middleware/validator.js).
export async function listAssessments(req, res) {
  const unavailable = dbUnavailableMessage('Assessment history');
  if (unavailable) return responseError(res, 503, unavailable);
  responseSuccess(res, await fetchAssessments(req.filters));
}

// GET /api/v1/assessments/:id
export async function getAssessment(req, res) {
  const unavailable = dbUnavailableMessage('Assessment history');
  if (unavailable) return responseError(res, 503, unavailable);

  const assessment = await fetchAssessmentById(req.params.id);
  if (!assessment) return responseError(res, 404, 'Assessment not found.');
  responseSuccess(res, assessment);
}
