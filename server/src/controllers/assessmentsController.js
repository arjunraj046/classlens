import { getDbStatus } from '../config/db.js';
import { listRecentAssessments, getAssessmentById } from '../services/assessmentService.js';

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

export async function listAssessments(req, res) {
  if (rejectIfNoDb(res)) return;
  res.json(await listRecentAssessments());
}

export async function getAssessment(req, res) {
  if (rejectIfNoDb(res)) return;
  const assessment = await getAssessmentById(req.params.id);
  if (!assessment) {
    return res.status(404).json({ error: 'Assessment not found.' });
  }
  res.json(assessment);
}
