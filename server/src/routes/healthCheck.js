import { Router } from 'express';
import { healthCheck } from '../controller/health.controller.js';

// Public. Mounted at /api/health in server.js.
const router = Router();

router.get('/', healthCheck);

export default router;
