import { describe, expect, it } from 'vitest';
import { PacketValidator } from '../src/services/packetValidator';
import { buildPacket } from '../src/utils/crc16';

describe('PacketValidator Service', () => {
  it('should accept valid HEARTBEAT packet', () => {
    const validPacket = '1|SIG001|GREEN|8|HEARTBEAT|0|2446';
    const result = PacketValidator.validate(validPacket);

    expect(result.isValid).toBe(true);
    if (result.isValid) {
      expect(result.packet.version).toBe('1');
      expect(result.packet.signalId).toBe('SIG001');
      expect(result.packet.aspect).toBe('GREEN');
      expect(result.packet.packetId).toBe(8);
      expect(result.packet.messageType).toBe('HEARTBEAT');
      expect(result.packet.reserved).toBe('0');
      expect(result.packet.crcReceived).toBe('2446');
      expect(result.packet.crcCalculated).toBe('2446');
    }
  });

  it('should accept valid ASPECT_UPDATE packet', () => {
    const built = buildPacket('1', 'SIG002', 'RED', 15, 'ASPECT_UPDATE', 0);
    const result = PacketValidator.validate(built.fullPacket);

    expect(result.isValid).toBe(true);
    if (result.isValid) {
      expect(result.packet.aspect).toBe('RED');
      expect(result.packet.messageType).toBe('ASPECT_UPDATE');
      expect(result.packet.packetId).toBe(15);
    }
  });

  it('should accept all valid aspects (RED, YELLOW, GREEN)', () => {
    for (const aspect of ['RED', 'YELLOW', 'GREEN']) {
      const built = buildPacket('1', 'SIG001', aspect, 1, 'ASPECT_UPDATE', 0);
      const result = PacketValidator.validate(built.fullPacket);
      expect(result.isValid).toBe(true);
    }
  });

  it('should reject packet with invalid CRC', () => {
    const packetWithBadCrc = '1|SIG001|GREEN|8|HEARTBEAT|0|9999';
    const result = PacketValidator.validate(packetWithBadCrc);

    expect(result.isValid).toBe(false);
    if (!result.isValid) {
      expect(result.error).toContain('CRC-16-CCITT mismatch');
      expect(result.partialPacket?.signalId).toBe('SIG001');
    }
  });

  it('should reject malformed packet with wrong field count', () => {
    const result1 = PacketValidator.validate('1|SIG001|GREEN|8|HEARTBEAT|0');
    expect(result1.isValid).toBe(false);
    if (!result1.isValid) {
      expect(result1.error).toContain('Invalid field count');
    }

    const result2 = PacketValidator.validate('1|SIG001|GREEN|8|HEARTBEAT|0|2446|EXTRA');
    expect(result2.isValid).toBe(false);
  });

  it('should reject non-string or empty input', () => {
    expect(PacketValidator.validate('').isValid).toBe(false);
    expect(PacketValidator.validate(null).isValid).toBe(false);
    expect(PacketValidator.validate(undefined).isValid).toBe(false);
    expect(PacketValidator.validate(12345).isValid).toBe(false);
  });

  it('should reject unsupported version', () => {
    const badVersion = '2|SIG001|GREEN|8|HEARTBEAT|0|2446';
    const result = PacketValidator.validate(badVersion);
    expect(result.isValid).toBe(false);
    if (!result.isValid) {
      expect(result.error).toContain('Unsupported protocol version');
    }
  });

  it('should reject invalid signal IDs', () => {
    const badSignal = '1|SIG$$$INVALID|GREEN|8|HEARTBEAT|0|2446';
    const result = PacketValidator.validate(badSignal);
    expect(result.isValid).toBe(false);
    if (!result.isValid) {
      expect(result.error).toContain('Invalid Signal ID format');
    }
  });

  it('should reject invalid aspect', () => {
    const badAspect = '1|SIG001|BLUE|8|HEARTBEAT|0|2446';
    const result = PacketValidator.validate(badAspect);
    expect(result.isValid).toBe(false);
    if (!result.isValid) {
      expect(result.error).toContain('Invalid Signal Aspect');
    }
  });

  it('should reject invalid packet ID', () => {
    const badPacketId = '1|SIG001|GREEN|-5|HEARTBEAT|0|2446';
    const result = PacketValidator.validate(badPacketId);
    expect(result.isValid).toBe(false);
    if (!result.isValid) {
      expect(result.error).toContain('Invalid Packet ID');
    }
  });

  it('should reject invalid message type', () => {
    const badType = '1|SIG001|GREEN|8|STATUS_CHECK|0|2446';
    const result = PacketValidator.validate(badType);
    expect(result.isValid).toBe(false);
    if (!result.isValid) {
      expect(result.error).toContain('Invalid Message Type');
    }
  });

  it('should reject invalid reserved field', () => {
    const badReserved = '1|SIG001|GREEN|8|HEARTBEAT|9|2446';
    const result = PacketValidator.validate(badReserved);
    expect(result.isValid).toBe(false);
    if (!result.isValid) {
      expect(result.error).toContain('Invalid Reserved field');
    }
  });
});
