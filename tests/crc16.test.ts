import { describe, expect, it } from 'vitest';
import { buildPacket, calculateCrc16, verifyCrc16 } from '../src/utils/crc16';

describe('CRC-16-CCITT Checksum Utility', () => {
  it('should match the hardware transmitter example 1 (HEARTBEAT with packetId 8)', () => {
    const payload = '1|SIG001|GREEN|8|HEARTBEAT|0';
    const crc = calculateCrc16(payload);
    expect(crc).toBe('2446');
  });

  it('should match the hardware transmitter example 2 (HEARTBEAT with packetId 1)', () => {
    const payload = '1|SIG001|GREEN|1|HEARTBEAT|0';
    const crc = calculateCrc16(payload);
    expect(crc).toBe('6A7F');
  });

  it('should calculate valid CRC for ASPECT_UPDATE packets', () => {
    const payload = '1|SIG001|RED|2|ASPECT_UPDATE|0';
    const crc = calculateCrc16(payload);
    expect(crc).toHaveLength(4);
    expect(/^[0-9A-F]{4}$/.test(crc)).toBe(true);

    const isValid = verifyCrc16(payload, crc);
    expect(isValid).toBe(true);
  });

  it('should verify CRCs case-insensitively', () => {
    const payload = '1|SIG001|GREEN|8|HEARTBEAT|0';
    expect(verifyCrc16(payload, '2446')).toBe(true);
    expect(verifyCrc16(payload, '2446'.toLowerCase())).toBe(true);
  });

  it('should reject incorrect CRCs', () => {
    const payload = '1|SIG001|GREEN|8|HEARTBEAT|0';
    expect(verifyCrc16(payload, '0000')).toBe(false);
    expect(verifyCrc16(payload, 'FFFF')).toBe(false);
    expect(verifyCrc16(payload, '123')).toBe(false);
  });

  it('should build a complete valid packet string with calculated CRC', () => {
    const built = buildPacket('1', 'SIG001', 'GREEN', 8, 'HEARTBEAT', 0);
    expect(built.crc).toBe('2446');
    expect(built.fullPacket).toBe('1|SIG001|GREEN|8|HEARTBEAT|0|2446');
  });
});
