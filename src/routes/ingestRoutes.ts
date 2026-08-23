import { Router } from 'express';
import { IngestController } from '../controllers/ingestController';
import { requireTransmitterAuth } from '../middleware/auth';

const router = Router();
const controller = new IngestController();

// POST /api/v1/ingest/packet
router.post('/packet', requireTransmitterAuth, controller.ingestPacket);

export default router;
