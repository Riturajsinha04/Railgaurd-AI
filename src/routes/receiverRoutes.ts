import { Router } from 'express';
import { ReceiverController } from '../controllers/receiverController';
import { requireReceiverAuth } from '../middleware/auth';

const router = Router();
const controller = new ReceiverController();

// Optional receiver authentication for receiver management
router.use(requireReceiverAuth);

// GET /api/v1/receivers
router.get('/', controller.getAllReceivers);

// GET /api/v1/receivers/:receiverId
router.get('/:receiverId', controller.getReceiverById);

// GET /api/v1/receivers/:receiverId/status
router.get('/:receiverId/status', controller.getReceiverStatus);

export default router;
