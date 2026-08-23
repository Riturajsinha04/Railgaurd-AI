import { beforeEach, describe, expect, it } from 'vitest';
import { DatabaseManager } from '../src/db/database';
import { EventRepository } from '../src/repositories/eventRepository';
import { ReceiverRepository } from '../src/repositories/receiverRepository';
import { SignalRepository } from '../src/repositories/signalRepository';
import { SignalService } from '../src/services/signalService';
import { buildPacket } from '../src/utils/crc16';

describe('SignalService Business Logic & State Machine (PostgreSQL)', () => {
  let signalService: SignalService;
  let signalRepo: SignalRepository;
  let eventRepo: EventRepository;
  let receiverRepo: ReceiverRepository;

  beforeEach(async () => {
    // Reset database to clean in-memory instance for test isolation
    await DatabaseManager.resetInstanceForTesting(':memory:');
    signalRepo = new SignalRepository();
    receiverRepo = new ReceiverRepository();
    eventRepo = new EventRepository();
    signalService = new SignalService(signalRepo, receiverRepo, eventRepo);
  });

  it('1. should register a new signal and accept initial ASPECT_UPDATE', async () => {
    const packet = buildPacket('1', 'SIG001', 'GREEN', 1, 'ASPECT_UPDATE', 0).fullPacket;
    const result = await signalService.ingestPacket({
      rawPacket: packet,
      receiverId: 'RX001'
    });

    expect(result.status).toBe('ACCEPTED');
    expect(result.signalId).toBe('SIG001');
    expect(result.aspect).toBe('GREEN');
    expect(result.signalState.currentAspect).toBe('GREEN');
    expect(result.signalState.lastPacketId).toBe(1);
    expect(result.signalState.status).toBe('ONLINE');

    const savedSignal = await signalRepo.findById('SIG001');
    expect(savedSignal).not.toBeNull();
    expect(savedSignal?.currentAspect).toBe('GREEN');
    expect(savedSignal?.lastPacketId).toBe(1);
  });

  it('2. should update signal aspect on newer ASPECT_UPDATE packet', async () => {
    // 1. Initial GREEN
    const p1 = buildPacket('1', 'SIG001', 'GREEN', 1, 'ASPECT_UPDATE', 0).fullPacket;
    await signalService.ingestPacket({ rawPacket: p1, receiverId: 'RX001' });

    // 2. Transition to RED with packet ID 2
    const p2 = buildPacket('1', 'SIG001', 'RED', 2, 'ASPECT_UPDATE', 0).fullPacket;
    const result = await signalService.ingestPacket({ rawPacket: p2, receiverId: 'RX001' });

    expect(result.status).toBe('ACCEPTED');
    expect(result.aspect).toBe('RED');
    expect(result.signalState.currentAspect).toBe('RED');
    expect(result.signalState.lastPacketId).toBe(2);

    const signal = await signalRepo.findById('SIG001');
    expect(signal?.currentAspect).toBe('RED');
  });

  it('3. should not alter signal aspect when receiving a HEARTBEAT packet', async () => {
    // 1. Initial RED
    const p1 = buildPacket('1', 'SIG001', 'RED', 5, 'ASPECT_UPDATE', 0).fullPacket;
    await signalService.ingestPacket({ rawPacket: p1, receiverId: 'RX001' });

    // 2. Heartbeat arrives with packet ID 6 (aspect parameter in packet is ignored)
    const p2 = buildPacket('1', 'SIG001', 'YELLOW', 6, 'HEARTBEAT', 0).fullPacket;
    const result = await signalService.ingestPacket({ rawPacket: p2, receiverId: 'RX001' });

    expect(result.status).toBe('ACCEPTED');
    // Aspect must remain RED as established by the latest valid ASPECT_UPDATE
    expect(result.aspect).toBe('RED');
    expect(result.signalState.currentAspect).toBe('RED');
    expect(result.signalState.lastPacketId).toBe(6);

    const signal = await signalRepo.findById('SIG001');
    expect(signal?.currentAspect).toBe('RED');
  });

  it('4. should detect and ignore duplicate packets without overwriting state', async () => {
    const p1 = buildPacket('1', 'SIG001', 'GREEN', 10, 'ASPECT_UPDATE', 0).fullPacket;
    await signalService.ingestPacket({ rawPacket: p1, receiverId: 'RX001' });

    // Resend same packet ID 10
    const pDup = buildPacket('1', 'SIG001', 'RED', 10, 'ASPECT_UPDATE', 0).fullPacket;
    const result = await signalService.ingestPacket({ rawPacket: pDup, receiverId: 'RX001' });

    expect(result.status).toBe('DUPLICATE');
    expect(result.signalState.currentAspect).toBe('GREEN'); // Unchanged
    expect(result.signalState.lastPacketId).toBe(10);

    const { events } = await eventRepo.findBySignalId('SIG001');
    expect(events.length).toBe(2);
    expect(events[0].processingStatus).toBe('DUPLICATE');
  });

  it('5. should detect and ignore minor out-of-order jitter packets', async () => {
    const pNew = buildPacket('1', 'SIG001', 'RED', 20, 'ASPECT_UPDATE', 0).fullPacket;
    await signalService.ingestPacket({ rawPacket: pNew, receiverId: 'RX001' });

    // Minor jitter: Packet ID 19 arrives late
    const pOld = buildPacket('1', 'SIG001', 'YELLOW', 19, 'ASPECT_UPDATE', 0).fullPacket;
    const result = await signalService.ingestPacket({ rawPacket: pOld, receiverId: 'RX001' });

    expect(result.status).toBe('OUT_OF_ORDER');
    expect(result.signalState.currentAspect).toBe('RED');
    expect(result.signalState.lastPacketId).toBe(20);

    const signal = await signalRepo.findById('SIG001');
    expect(signal?.currentAspect).toBe('RED');
    expect(signal?.lastPacketId).toBe(20);
  });

  it('6. should recover from ESP32 reboot / sequence reset when packetId restarts from 1', async () => {
    // 1. ESP32 ran up to packet ID 150
    const pPrev = buildPacket('1', 'SIG001', 'GREEN', 150, 'ASPECT_UPDATE', 0).fullPacket;
    await signalService.ingestPacket({ rawPacket: pPrev, receiverId: 'RX001' });

    // 2. ESP32 powered off, restarts, and sends packet ID 1 with RED aspect
    const pReboot = buildPacket('1', 'SIG001', 'RED', 1, 'ASPECT_UPDATE', 0).fullPacket;
    const result = await signalService.ingestPacket({ rawPacket: pReboot, receiverId: 'RX001' });

    expect(result.status).toBe('ACCEPTED');
    expect(result.signalState.currentAspect).toBe('RED');
    expect(result.signalState.lastPacketId).toBe(1);

    const signal = await signalRepo.findById('SIG001');
    expect(signal?.currentAspect).toBe('RED');
    expect(signal?.lastPacketId).toBe(1);
  });

  it('7. should register and update receiver metadata during ingestion', async () => {
    const packet = buildPacket('1', 'SIG001', 'GREEN', 1, 'ASPECT_UPDATE', 0).fullPacket;
    const result = await signalService.ingestPacket({
      rawPacket: packet,
      receiverId: 'RX_CAB_04',
      ipAddress: '192.168.1.150'
    });

    expect(result.receiverId).toBe('RX_CAB_04');
    expect(result.receiverState.status).toBe('ONLINE');
    expect(result.receiverState.ipAddress).toBe('192.168.1.150');

    const receiver = await receiverRepo.findById('RX_CAB_04');
    expect(receiver).not.toBeNull();
    expect(receiver?.ipAddress).toBe('192.168.1.150');
  });

  it('8. should rollback database transaction on unexpected mid-flight error', async () => {
    const db = DatabaseManager.getInstance();

    // Verify transaction rollback behavior
    await expect(
      db.transaction(async (client) => {
        await signalRepo.upsert({
          signalId: 'SIG_FAIL',
          currentAspect: 'GREEN',
          lastPacketId: 1,
          lastSeen: new Date().toISOString(),
          status: 'ONLINE'
        }, client);

        // Simulate unexpected database / processing failure
        throw new Error('SIMULATED_TRANSACTION_FAILURE');
      })
    ).rejects.toThrow('SIMULATED_TRANSACTION_FAILURE');

    // Confirm that SIG_FAIL was rolled back and never committed
    const signal = await signalRepo.findById('SIG_FAIL');
    expect(signal).toBeNull();
  });
});
