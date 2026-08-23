/**
 * FogSafe Core Domain Types & Interfaces
 */

export type SignalAspect = 'RED' | 'YELLOW' | 'GREEN';

export type MessageType = 'HEARTBEAT' | 'ASPECT_UPDATE';

export type SignalStatus = 'ONLINE' | 'DEGRADED' | 'OFFLINE' | 'UNKNOWN';

export type ReceiverStatus = 'ONLINE' | 'OFFLINE' | 'UNKNOWN';

export type PacketProcessingStatus = 'ACCEPTED' | 'DUPLICATE' | 'OUT_OF_ORDER' | 'REJECTED';

export interface ParsedPacket {
  version: string;
  signalId: string;
  aspect: SignalAspect;
  packetId: number;
  messageType: MessageType;
  reserved: string;
  crcReceived: string;
  crcCalculated: string;
  rawPayload: string;
  rawPacket: string;
  isValid: boolean;
  validationError?: string;
}

export interface PacketValidationSuccess {
  isValid: true;
  packet: ParsedPacket;
}

export interface PacketValidationFailure {
  isValid: false;
  error: string;
  rawPacket: string;
  partialPacket?: Partial<ParsedPacket>;
}

export type PacketValidationResult = PacketValidationSuccess | PacketValidationFailure;

export interface SignalRecord {
  signalId: string;
  currentAspect: SignalAspect;
  lastPacketId: number;
  lastSeen: string;
  status: SignalStatus;
  lastAspectChange: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReceiverRecord {
  receiverId: string;
  name: string;
  lastSeen: string;
  status: ReceiverStatus;
  ipAddress: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SignalEventRecord {
  id: number;
  signalId: string;
  receiverId: string;
  packetId: number;
  aspect: SignalAspect | string;
  messageType: MessageType | string;
  rawPacket: string;
  crcReceived: string;
  crcCalculated: string;
  isValid: boolean;
  validationError: string | null;
  processingStatus: PacketProcessingStatus;
  receivedAt: string;
}

export interface IngestionResult {
  status: PacketProcessingStatus;
  message: string;
  signalId: string;
  receiverId: string;
  packetId: number;
  aspect: SignalAspect;
  messageType: MessageType;
  signalState: SignalRecord;
  receiverState: ReceiverRecord;
  event: SignalEventRecord;
}

export interface SystemHealth {
  status: 'healthy' | 'degraded' | 'unhealthy';
  uptimeSeconds: number;
  timestamp: string;
  version: string;
  database: {
    connected: boolean;
    type: string;
    path: string;
  };
  metrics: {
    totalSignals: number;
    activeSignals: number;
    totalReceivers: number;
    activeReceivers: number;
    totalEvents: number;
  };
}
