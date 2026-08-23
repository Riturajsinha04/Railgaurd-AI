import { config } from '../config';
import { DatabaseManager } from '../db/database';
import { EventRepository } from '../repositories/eventRepository';
import { ReceiverRepository } from '../repositories/receiverRepository';
import { SignalRepository } from '../repositories/signalRepository';
import {
  IngestionResult,
  PacketProcessingStatus,
  ReceiverRecord,
  SignalAspect,
  SignalEventRecord,
  SignalRecord,
  SignalStatus
} from '../types';
import { logger } from '../utils/logger';
import { PacketValidationError, PacketValidator } from './packetValidator';

export interface IngestPacketInput {
  rawPacket: string;
  receiverId?: string;
  ipAddress?: string | null;
}

export class SignalService {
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

  /**
   * Evaluates dynamic status for a signal based on lastSeen timestamp and configured timeouts.
   */
  public evaluateSignalStatus(signal: SignalRecord): SignalStatus {
    const lastSeenTime = new Date(signal.lastSeen).getTime();
    const elapsedSeconds = (Date.now() - lastSeenTime) / 1000;

    if (elapsedSeconds <= config.signalTimeoutSeconds) {
      return 'ONLINE';
    } else if (elapsedSeconds <= config.signalTimeoutSeconds * 2) {
      return 'DEGRADED';
    } else {
      return 'OFFLINE';
    }
  }

  /**
   * Ingests and processes a raw railway signal packet inside an atomic database transaction.
   */
  public async ingestPacket(input: IngestPacketInput): Promise<IngestionResult> {
    const receiverId = (input.receiverId || 'RX_DEFAULT').trim().toUpperCase();
    const now = new Date().toISOString();

    // 1. Parse and validate packet structure & CRC
    const validation = PacketValidator.validate(input.rawPacket);

    if (!validation.isValid) {
      logger.warn(
        { rawPacket: input.rawPacket, error: validation.error, receiverId },
        'Packet validation failed'
      );

      // Persist rejected event audit record
      const partial = validation.partialPacket;
      await this.eventRepo.create({
        signalId: partial?.signalId || 'UNKNOWN',
        receiverId,
        packetId: partial?.packetId || 0,
        aspect: partial?.aspect || 'UNKNOWN',
        messageType: partial?.messageType || 'UNKNOWN',
        rawPacket: input.rawPacket,
        crcReceived: partial?.crcReceived || 'NONE',
        crcCalculated: partial?.crcCalculated || 'NONE',
        isValid: false,
        validationError: validation.error,
        processingStatus: 'REJECTED',
        receivedAt: now
      });

      throw new PacketValidationError(validation.error, 'INVALID_PACKET');
    }

    const { packet } = validation;

    // The lock and the read/decision that follows it must be in the same
    // transaction. This prevents a stale packet-order decision from being
    // committed after a newer packet for the same signal.
    const { signalState, receiverState, event, processingStatus, targetAspect, statusMessage } = await DatabaseManager.getInstance().transaction(async (client) => {
      await this.signalRepo.lockForPacketProcessing(packet.signalId, client);
      const existingSignal = await this.signalRepo.findById(packet.signalId, client);

      let processingStatus: PacketProcessingStatus = 'ACCEPTED';
      let targetAspect: SignalAspect;
      let targetPacketId: number;
      let statusMessage: string;

      if (!existingSignal) {
        targetAspect = packet.aspect;
        targetPacketId = packet.packetId;
        statusMessage = `Signal ${packet.signalId} registered with aspect ${targetAspect}`;
      } else if (packet.packetId === existingSignal.lastPacketId) {
        processingStatus = 'DUPLICATE';
        targetAspect = existingSignal.currentAspect;
        targetPacketId = existingSignal.lastPacketId;
        statusMessage = `Duplicate packet ID ${packet.packetId} ignored for signal ${packet.signalId}`;
      } else if (packet.packetId < existingSignal.lastPacketId) {
        const isDeviceReboot =
          packet.packetId === 1 ||
          (existingSignal.lastPacketId - packet.packetId) >= config.sequenceResetThreshold ||
          this.evaluateSignalStatus(existingSignal) === 'OFFLINE';

        if (isDeviceReboot) {
          logger.info(
            {
              signalId: packet.signalId,
              previousPacketId: existingSignal.lastPacketId,
              newPacketId: packet.packetId
            },
            'ESP32 microcontroller restart or sequence reset detected'
          );
          targetPacketId = packet.packetId;
          targetAspect = packet.messageType === 'ASPECT_UPDATE'
            ? packet.aspect
            : existingSignal.currentAspect;
          statusMessage = packet.messageType === 'ASPECT_UPDATE'
            ? `Signal ${packet.signalId} restarted with aspect ${targetAspect}`
            : `Signal ${packet.signalId} restarted (heartbeat acknowledged, aspect remained ${targetAspect})`;
        } else {
          processingStatus = 'OUT_OF_ORDER';
          targetAspect = existingSignal.currentAspect;
          targetPacketId = existingSignal.lastPacketId;
          statusMessage = `Out-of-order packet ID ${packet.packetId} ignored (last known: ${existingSignal.lastPacketId})`;
        }
      } else {
        targetPacketId = packet.packetId;
        targetAspect = packet.messageType === 'ASPECT_UPDATE'
          ? packet.aspect
          : existingSignal.currentAspect;
        statusMessage = packet.messageType === 'ASPECT_UPDATE'
          ? `Signal ${packet.signalId} aspect updated to ${targetAspect}`
          : `Signal ${packet.signalId} heartbeat acknowledged (aspect remained ${targetAspect})`;
      }

      const lastAspectChange =
        !existingSignal || existingSignal.currentAspect !== targetAspect
          ? now
          : existingSignal.lastAspectChange;

      // 2. Persist Signal State
      const updatedSignal = await this.signalRepo.upsert({
        signalId: packet.signalId,
        currentAspect: targetAspect,
        lastPacketId: targetPacketId,
        lastSeen: now,
        status: 'ONLINE',
        lastAspectChange
      }, client);

      // 3. Update Receiver State
      const updatedReceiver = await this.receiverRepo.upsert({
        receiverId,
        name: `Receiver ${receiverId}`,
        lastSeen: now,
        status: 'ONLINE',
        ipAddress: input.ipAddress || null
      }, client);

      // 4. Record Signal Event
      const recordedEvent = await this.eventRepo.create({
        signalId: packet.signalId,
        receiverId,
        packetId: packet.packetId,
        aspect: packet.aspect,
        messageType: packet.messageType,
        rawPacket: packet.rawPacket,
        crcReceived: packet.crcReceived,
        crcCalculated: packet.crcCalculated,
        isValid: true,
        validationError: null,
        processingStatus,
        receivedAt: now
      }, client);

      return {
        signalState: updatedSignal,
        receiverState: updatedReceiver,
        event: recordedEvent,
        processingStatus,
        targetAspect,
        statusMessage
      };
    });

    logger.info(
      {
        signalId: packet.signalId,
        packetId: packet.packetId,
        messageType: packet.messageType,
        aspect: targetAspect,
        processingStatus,
        receiverId
      },
      'Packet processed successfully'
    );

    return {
      status: processingStatus,
      message: statusMessage,
      signalId: packet.signalId,
      receiverId,
      packetId: packet.packetId,
      aspect: targetAspect,
      messageType: packet.messageType,
      signalState: {
        ...signalState,
        status: this.evaluateSignalStatus(signalState)
      },
      receiverState,
      event
    };
  }

  public async getAllSignals(): Promise<SignalRecord[]> {
    const signals = await this.signalRepo.findAll();
    return signals.map((sig) => ({
      ...sig,
      status: this.evaluateSignalStatus(sig)
    }));
  }

  public async getSignalById(signalId: string): Promise<SignalRecord | null> {
    const signal = await this.signalRepo.findById(signalId.trim().toUpperCase());
    if (!signal) return null;
    return {
      ...signal,
      status: this.evaluateSignalStatus(signal)
    };
  }

  public async getSignalEvents(
    signalId: string,
    options?: { limit?: number; offset?: number; messageType?: string }
  ): Promise<{ events: SignalEventRecord[]; total: number }> {
    return this.eventRepo.findBySignalId(signalId.trim().toUpperCase(), options);
  }

  public async getSignalStatus(signalId: string): Promise<{
    signalId: string;
    currentAspect: SignalAspect;
    status: SignalStatus;
    lastSeen: string;
    lastPacketId: number;
    latestEvent: SignalEventRecord | null;
  } | null> {
    const signal = await this.getSignalById(signalId);
    if (!signal) return null;

    const latestEvent = await this.eventRepo.findLatestBySignalId(signal.signalId);

    return {
      signalId: signal.signalId,
      currentAspect: signal.currentAspect,
      status: signal.status,
      lastSeen: signal.lastSeen,
      lastPacketId: signal.lastPacketId,
      latestEvent
    };
  }
}
