import { z } from 'zod';
import { getDbStatus } from '../config/db.js';
import { listAssessments as findAssessments, getAssessmentById } from '../services/assessmentService.js';

// Returns true (and sends a 503) if history can't be served.
function rejectIfNoDb(res) {
  const status = getDbStatus();
  if (status === 'connected') return false;

  const error =
    status === 'disabled'
      ? 'Assessment history is disabled: no database is configured (MONGODB_URI is not set).'
      : 'Assessment history is unavailable: the database could not be reached.';
  res.status(503).json({ error });
  return true;
}

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD');
const filtersSchema = z.object({
  search: z.string().trim().max(100).optional(),
  label: z.enum(['Poor', 'Average', 'Good', 'Excellent']).optional(),
  from: dateString.optional(),
  to: dateString.optional(),
});

// GET /api/assessments?search=&label=&from=YYYY-MM-DD&to=YYYY-MM-DD
export async function listAssessments(req, res) {
  if (rejectIfNoDb(res)) return;

  // Treat empty query values as "not set".
  const raw = Object.fromEntries(Object.entries(req.query).filter(([, v]) => v !== ''));
  const parsed = filtersSchema.safeParse(raw);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid filters.' });
  }
  const { search, label, from, to } = parsed.data;

  res.json(
    await findAssessments({
      search: search || undefined,
      label,
      from: from ? new Date(`${from}T00:00:00`) : undefined,
      to: to ? new Date(`${to}T23:59:59.999`) : undefined,
    }),
  );
}

export async function getAssessment(req, res) {
  if (rejectIfNoDb(res)) return;
  const assessment = await getAssessmentById(req.params.id);
  if (!assessment) {
    return res.status(404).json({ error: 'Assessment not found.' });
  }
  res.json(assessment);
}
