import { Router } from 'express';
import { analyze } from '../controller/analysis.controller.js';
import { getAssessment, listAssessments } from '../controller/assessment.controller.js';
import { checkAuth } from '../controller/auth.controller.js';
import { listErrors } from '../controller/errorLog.controller.js';
import { requireAppPassword } from '../middleware/token.js';
import { uploadRecording } from '../middleware/upload.js';
import { validateAnalysisBody, validateAssessmentListQuery } from '../middleware/validator.js';

// Every route here needs the app password (middleware/token.js).
// For /analyze the password is checked before the upload is accepted.
export function createAssessmentRouter() {
  const router = Router();

  router.get('/auth/check', requireAppPassword, checkAuth);
  router.post('/analyze', requireAppPassword, uploadRecording, validateAnalysisBody, analyze);
  router.get('/assessments', requireAppPassword, validateAssessmentListQuery, listAssessments);
  router.get('/assessments/:id', requireAppPassword, getAssessment);
  router.get('/logs', requireAppPassword, listErrors);

  return router;
}
