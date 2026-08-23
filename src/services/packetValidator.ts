import { MessageType, PacketValidationResult, ParsedPacket, SignalAspect } from '../types';
import { calculateCrc16, verifyCrc16 } from '../utils/crc16';

const VALID_ASPECTS: ReadonlySet<string> = new Set(['RED', 'YELLOW', 'GREEN']);
const VALID_MESSAGE_TYPES: ReadonlySet<string> = new Set(['HEARTBEAT', 'ASPECT_UPDATE']);
const VALID_SIGNAL_ID_REGEX = /^[A-Za-z0-9_-]{1,32}$/;

export class PacketValidationError extends Error {
  constructor(message: string, public readonly code: string) {
    super(message);
    this.name = 'PacketValidationError';
  }
}

/**
 * Dedicated Packet Parser and Validator for FogSafe Railway Signal Packets.
 * Expected format: VERSION|SIGNAL_ID|ASPECT|PACKET_ID|MESSAGE_TYPE|0|CRC16
 */
export class PacketValidator {
  /**
   * Parses and validates a raw FogSafe packet string.
   */
  public static validate(rawInput: unknown): PacketValidationResult {
    if (typeof rawInput !== 'string' || rawInput.trim().length === 0) {
      return {
        isValid: false,
        error: 'Packet must be a non-empty string',
        rawPacket: String(rawInput ?? '')
      };
    }

    const trimmedPacket = rawInput.trim();
    const parts = trimmedPacket.split('|');

    // 1. Validate Field Count
    if (parts.length !== 7) {
      return {
        isValid: false,
        error: `Invalid field count: expected 7 fields separated by '|', but received ${parts.length}`,
        rawPacket: trimmedPacket
      };
    }

    const [version, signalId, aspectRaw, packetIdRaw, messageTypeRaw, reserved, crcReceived] = parts;

    // 2. Validate Version
    if (version !== '1') {
      return {
        isValid: false,
        error: `Unsupported protocol version: '${version}'. Expected version '1'`,
        rawPacket: trimmedPacket
      };
    }

    // 3. Validate Signal ID
    if (!VALID_SIGNAL_ID_REGEX.test(signalId)) {
      return {
        isValid: false,
        error: `Invalid Signal ID format: '${signalId}'. Must be 1-32 alphanumeric/hyphen/underscore characters`,
        rawPacket: trimmedPacket
      };
    }

    // 4. Validate Aspect
    const aspectUpper = aspectRaw.toUpperCase();
    if (!VALID_ASPECTS.has(aspectUpper)) {
      return {
        isValid: false,
        error: `Invalid Signal Aspect: '${aspectRaw}'. Must be one of RED, YELLOW, GREEN`,
        rawPacket: trimmedPacket
      };
    }
    const aspect = aspectUpper as SignalAspect;

    // 5. Validate Packet ID
    if (!/^\d+$/.test(packetIdRaw)) {
      return {
        isValid: false,
        error: `Invalid Packet ID: '${packetIdRaw}'. Must be a non-negative integer`,
        rawPacket: trimmedPacket
      };
    }
    const packetId = parseInt(packetIdRaw, 10);
    if (Number.isNaN(packetId) || packetId < 0) {
      return {
        isValid: false,
        error: `Invalid Packet ID: '${packetIdRaw}'. Must be a non-negative integer`,
        rawPacket: trimmedPacket
      };
    }

    // 6. Validate Message Type
    const messageTypeUpper = messageTypeRaw.toUpperCase();
    if (!VALID_MESSAGE_TYPES.has(messageTypeUpper)) {
      return {
        isValid: false,
        error: `Invalid Message Type: '${messageTypeRaw}'. Must be one of HEARTBEAT, ASPECT_UPDATE`,
        rawPacket: trimmedPacket
      };
    }
    const messageType = messageTypeUpper as MessageType;

    // 7. Validate Reserved / Value field (0)
    if (reserved !== '0') {
      return {
        isValid: false,
        error: `Invalid Reserved field: '${reserved}'. Expected '0'`,
        rawPacket: trimmedPacket
      };
    }

    // 8. Reconstruct Payload for CRC calculation
    const rawPayload = `${version}|${signalId}|${aspectRaw}|${packetIdRaw}|${messageTypeRaw}|${reserved}`;
    const crcCalculated = calculateCrc16(rawPayload);

    // 9. Validate CRC Checksum
    if (!verifyCrc16(rawPayload, crcReceived)) {
      return {
        isValid: false,
        error: `CRC-16-CCITT mismatch: expected '${crcCalculated}', received '${crcReceived.toUpperCase()}'`,
        rawPacket: trimmedPacket,
        partialPacket: {
          version,
          signalId,
          aspect,
          packetId,
          messageType,
          reserved,
          crcReceived: crcReceived.toUpperCase(),
          crcCalculated,
          rawPayload,
          rawPacket: trimmedPacket
        }
      };
    }

    const parsed: ParsedPacket = {
      version,
      signalId,
      aspect,
      packetId,
      messageType,
      reserved,
      crcReceived: crcReceived.toUpperCase(),
      crcCalculated,
      rawPayload,
      rawPacket: trimmedPacket,
      isValid: true
    };

    return {
      isValid: true,
      packet: parsed
    };
  }
}
