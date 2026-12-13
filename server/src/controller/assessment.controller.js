import { z } from 'zod';
import { dbUnavailableMessage } from '../helper/helper.js';
import { responseError, responseSuccess } from '../helper/response.helper.js';
import { fetchAssessmentById, fetchAssessments } from '../middleware/fetchDB.js';

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD');
const filtersSchema = z.object({
  search: z.string().trim().max(100).optional(),
  label: z.enum(['Poor', 'Average', 'Good', 'Excellent']).optional(),
  from: dateString.optional(),
  to: dateString.optional(),
});

// GET /api/assessments?search=&label=&from=YYYY-MM-DD&to=YYYY-MM-DD
export async function listAssessments(req, res) {
  const unavailable = dbUnavailableMessage('Assessment history');
  if (unavailable) return responseError(res, 503, unavailable);

  // Treat empty query values as "not set".
  const raw = Object.fromEntries(Object.entries(req.query).filter(([, v]) => v !== ''));
  const parsed = filtersSchema.safeParse(raw);
  if (!parsed.success) return responseError(res, 400, 'Invalid filters.');

  const { search, label, from, to } = parsed.data;
  const assessments = await fetchAssessments({
    search: search || undefined,
    label,
    from: from ? new Date(`${from}T00:00:00`) : undefined,
    to: to ? new Date(`${to}T23:59:59.999`) : undefined,
  });
  responseSuccess(res, assessments);
}

// GET /api/assessments/:id
export async function getAssessment(req, res) {
  const unavailable = dbUnavailableMessage('Assessment history');
  if (unavailable) return responseError(res, 503, unavailable);

  const assessment = await fetchAssessmentById(req.params.id);
  if (!assessment) return responseError(res, 404, 'Assessment not found.');
  responseSuccess(res, assessment);
}
