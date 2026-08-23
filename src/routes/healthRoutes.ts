import { Router } from 'express';
import { HealthController } from '../controllers/healthController';

const router = Router();
const controller = new HealthController();

// GET /api/v1/health
router.get('/', controller.getHealth);

export default router;
