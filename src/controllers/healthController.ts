import { Request, Response } from 'express';
import { config } from '../config';
import { DatabaseManager } from '../db/database';
import { EventRepository } from '../repositories/eventRepository';
import { ReceiverRepository } from '../repositories/receiverRepository';
import { SignalRepository } from '../repositories/signalRepository';

export class HealthController {
  private signalRepo: SignalRepository;
  private receiverRepo: ReceiverRepository;
  private eventRepo: EventRepository;

  constructor(
    signalRepo = new SignalRepository(),
    receiverRepo = new ReceiverRepository(),
    eventRepo = new EventRepository()
  ) {
    this.signalRepo = signalRepo;
    this.receiverRepo = receiverRepo;
    this.eventRepo = eventRepo;
  }

  public getHealth = async (_req: Request, res: Response): Promise<void> => {
    const dbHealth = await DatabaseManager.getInstance().checkHealth();
    let totalSignals = 0;
    let activeSignals = 0;
    let totalReceivers = 0;
    let activeReceivers = 0;
    let totalEvents = 0;

    if (dbHealth.connected) {
      try {
        [totalSignals, activeSignals, totalReceivers, activeReceivers, totalEvents] = await Promise.all([
          this.signalRepo.countTotal(),
          this.signalRepo.countActive(config.signalTimeoutSeconds),
          this.receiverRepo.countTotal(),
          this.receiverRepo.countActive(config.receiverTimeoutSeconds),
          this.eventRepo.countTotal()
        ]);
      } catch (metricsErr) {
        // Log metrics calculation error without crashing health check
      }
    }

    const isHealthy = dbHealth.connected;

    const response = {
      status: isHealthy ? 'healthy' : 'unhealthy',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      database: {
        connected: dbHealth.connected,
        type: 'supabase-postgresql',
        error: dbHealth.error
      },
      metrics: {
        totalSignals,
        activeSignals,
        totalReceivers,
        activeReceivers,
        totalEvents
      },
      memory: process.memoryUsage()
    };

    res.status(isHealthy ? 200 : 503).json(response);
  };
}
