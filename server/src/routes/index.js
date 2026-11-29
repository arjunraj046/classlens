import { Router } from 'express';
import { requireAppPassword } from '../middleware/requireAppPassword.js';
import { uploadRecording } from '../middleware/upload.js';
import { getHealth } from '../controllers/healthController.js';
import { getConfig, checkAuth } from '../controllers/configController.js';
import { analyze } from '../controllers/analyzeController.js';
import { listAssessments, getAssessment } from '../controllers/assessmentsController.js';
// GET /api/assessments supports ?search=&label=&from=&to= filters.
import { listErrors } from '../controllers/errorLogController.js';

const router = Router();

// Public
router.get('/health', getHealth);
router.get('/config', getConfig);

// Password-protected (no-op when APP_PASSWORD is not set).
// The password is checked before the upload is accepted.
router.get('/auth/check', requireAppPassword, checkAuth);
router.post('/analyze', requireAppPassword, uploadRecording, analyze);
router.get('/assessments', requireAppPassword, listAssessments);
router.get('/assessments/:id', requireAppPassword, getAssessment);
router.get('/logs', requireAppPassword, listErrors);

export default router;
