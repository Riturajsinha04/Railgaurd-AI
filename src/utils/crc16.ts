/**
 * CRC-16-CCITT implementation for FogSafe railway signal packets.
 * 
 * Specifications:
 * - Initial Value: 0xFFFF
 * - Polynomial: 0x1021 (X^16 + X^12 + X^5 + 1)
 * - Direction: MSB-first (Big Endian)
 * - Output format: 4-digit uppercase Hexadecimal (zero-padded)
 */

export function calculateCrc16(input: string): string {
  let crc = 0xFFFF;
  
  for (let i = 0; i < input.length; i++) {
    const byte = input.charCodeAt(i);
    crc ^= (byte << 8);
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
      } else {
        crc = (crc << 1) & 0xFFFF;
      }
    }
  }

  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Verifies if the provided CRC matches the calculated CRC for the payload.
 * Comparison is case-insensitive.
 */
export function verifyCrc16(payload: string, expectedCrc: string): boolean {
  if (!expectedCrc || expectedCrc.length !== 4) {
    return false;
  }
  const calculated = calculateCrc16(payload);
  return calculated.toUpperCase() === expectedCrc.toUpperCase();
}

/**
 * Assembles and calculates CRC for a complete FogSafe packet string.
 * Example format: "VERSION|SIGNAL_ID|ASPECT|PACKET_ID|MESSAGE_TYPE|0|CRC16"
 */
export function buildPacket(
  version: string | number,
  signalId: string,
  aspect: string,
  packetId: number,
  messageType: string,
  reserved: string | number = 0
): { rawPayload: string; crc: string; fullPacket: string } {
  const rawPayload = `${version}|${signalId}|${aspect}|${packetId}|${messageType}|${reserved}`;
  const crc = calculateCrc16(rawPayload);
  const fullPacket = `${rawPayload}|${crc}`;
  return { rawPayload, crc, fullPacket };
}
