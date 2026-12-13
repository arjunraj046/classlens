import { Router } from 'express';
import { verifyToken } from '../middleware/token.js';
import { uploadRecording } from '../middleware/upload.js';
import { healthCheck } from '../controller/health.controller.js';
import { login } from '../controller/auth.controller.js';
import { analyze } from '../controller/analysis.controller.js';
import { listAssessments, getAssessment } from '../controller/assessment.controller.js';
import { listErrors } from '../controller/errorLog.controller.js';

// All API routes, mounted at /api in server.js.
const router = Router();

// Public
router.get('/health', healthCheck);
router.post('/auth/login', login);

// Every route below this line needs a valid JWT.
router.use(verifyToken);

router.post('/analyze', uploadRecording, analyze);
router.get('/assessments', listAssessments);
router.get('/assessments/:id', getAssessment);
router.get('/logs', listErrors);

export default router;
