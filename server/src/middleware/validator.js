import { z } from 'zod';
import { responseError } from '../helper/response.helper.js';

// Request checks that run before the controllers. On success the cleaned values
// are put on req (req.filters, req.classInfo) for the controller to use.

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD');

const assessmentListSchema = z.object({
  search: z.string().trim().max(100).optional(),
  label: z.enum(['Poor', 'Average', 'Good', 'Excellent']).optional(),
  from: dateString.optional(),
  to: dateString.optional(),
});

/** GET /assessments: checks ?search=&label=&from=YYYY-MM-DD&to=YYYY-MM-DD and sets req.filters. */
export function validateAssessmentListQuery(req, res, next) {
  // Treat empty query values as "not set".
  const raw = Object.fromEntries(Object.entries(req.query).filter(([, v]) => v !== ''));
  const parsed = assessmentListSchema.safeParse(raw);
  if (!parsed.success) return responseError(res, 400, 'Invalid filters.');

  const { search, label, from, to } = parsed.data;
  req.filters = {
    search: search || undefined,
    label,
    from: from ? new Date(`${from}T00:00:00`) : undefined,
    to: to ? new Date(`${to}T23:59:59.999`) : undefined,
  };
  next();
}

/** Trims a text field from the upload form; empty becomes undefined. */
function textField(value, maxLength) {
  const text = typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
  return text || undefined;
}

/**
 * POST /analyze, after the upload: cleans the class name and ID typed by the user
 * and sets req.classInfo. The filename is never used. This check never rejects,
 * so the uploaded file is always deleted by the controller.
 */
export function validateAnalysisBody(req, res, next) {
  req.classInfo = {
    classTitle: textField(req.body?.classTitle, 120),
    classId: textField(req.body?.classId, 40),
  };
  next();
}
