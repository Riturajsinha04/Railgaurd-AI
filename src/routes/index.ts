import { Router } from 'express';
import healthRoutes from './healthRoutes';
import ingestRoutes from './ingestRoutes';
import receiverRoutes from './receiverRoutes';
import signalRoutes from './signalRoutes';

const router = Router();

// Ingestion API
router.use('/ingest', ingestRoutes);

// Signals API
router.use('/signals', signalRoutes);

// Receivers API
router.use('/receivers', receiverRoutes);

// Health check API
router.use('/health', healthRoutes);

export default router;
