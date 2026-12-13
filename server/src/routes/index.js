import { Router } from 'express';
import { verifyToken } from '../middleware/token.js';
import { uploadRecording } from '../middleware/upload.js';
import { healthCheck } from '../controller/health.controller.js';
import { login } from '../controller/auth.controller.js';
import { analyze } from '../controller/analysis.controller.js';
import { listAssessments, getAssessment } from '../controller/assessment.controller.js';
import { listErrors } from '../controller/errorLog.controller.js';

const router = Router();

router.get('/health', healthCheck);
router.post('/auth/login', login);

router.post('/analyze', verifyToken, uploadRecording, analyze);
router.get('/assessments', verifyToken, listAssessments);
router.get('/assessments/:id', verifyToken, getAssessment);
router.get('/logs', verifyToken, listErrors);

export default router;
