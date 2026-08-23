import { Router } from 'express';
import { SignalController } from '../controllers/signalController';
import { requireReceiverAuth } from '../middleware/auth';

const router = Router();
const controller = new SignalController();

// Optional receiver authentication for signal queries
router.use(requireReceiverAuth);

// GET /api/v1/signals
router.get('/', controller.getAllSignals);

// GET /api/v1/signals/:signalId
router.get('/:signalId', controller.getSignalById);

// GET /api/v1/signals/:signalId/events
router.get('/:signalId/events', controller.getSignalEvents);

// GET /api/v1/signals/:signalId/status
router.get('/:signalId/status', controller.getSignalStatus);

export default router;
