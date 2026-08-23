import { config } from '../config';
import { EventRepository } from '../repositories/eventRepository';
import { ReceiverRepository } from '../repositories/receiverRepository';
import { ReceiverRecord, ReceiverStatus } from '../types';

export class ReceiverService {
  private receiverRepo: ReceiverRepository;
  private eventRepo: EventRepository;

  constructor(
    receiverRepo = new ReceiverRepository(),
    eventRepo = new EventRepository()
  ) {
    this.receiverRepo = receiverRepo;
    this.eventRepo = eventRepo;
  }

  public evaluateReceiverStatus(receiver: ReceiverRecord): ReceiverStatus {
    const lastSeenTime = new Date(receiver.lastSeen).getTime();
    const elapsedSeconds = (Date.now() - lastSeenTime) / 1000;

    if (elapsedSeconds <= config.receiverTimeoutSeconds) {
      return 'ONLINE';
    }
    return 'OFFLINE';
  }

  public async getAllReceivers(): Promise<ReceiverRecord[]> {
    const receivers = await this.receiverRepo.findAll();
    return receivers.map((rx) => ({
      ...rx,
      status: this.evaluateReceiverStatus(rx)
    }));
  }

  public async getReceiverById(receiverId: string): Promise<ReceiverRecord | null> {
    const receiver = await this.receiverRepo.findById(receiverId.trim().toUpperCase());
    if (!receiver) return null;
    return {
      ...receiver,
      status: this.evaluateReceiverStatus(receiver)
    };
  }

  public async getReceiverStatus(receiverId: string): Promise<{
    receiverId: string;
    name: string;
    status: ReceiverStatus;
    lastSeen: string;
    ipAddress: string | null;
    recentEventsCount: number;
  } | null> {
    const receiver = await this.getReceiverById(receiverId);
    if (!receiver) return null;

    const { total } = await this.eventRepo.findByReceiverId(receiver.receiverId, { limit: 1 });

    return {
      receiverId: receiver.receiverId,
      name: receiver.name,
      status: receiver.status,
      lastSeen: receiver.lastSeen,
      ipAddress: receiver.ipAddress,
      recentEventsCount: total
    };
  }
}
