import { Router } from 'express';
import { createAssessmentRouter } from './assessment.routes.js';

// All version 1 API routes. Mounted at /api/v1 in server.js.
const router = Router();

router.use('/', createAssessmentRouter());

export default router;
