import { beforeEach, describe, expect, it } from 'vitest';
import { DatabaseManager } from '../src/db/database';
import { EventRepository } from '../src/repositories/eventRepository';
import { ReceiverRepository } from '../src/repositories/receiverRepository';
import { SignalRepository } from '../src/repositories/signalRepository';
import { SignalService } from '../src/services/signalService';
import { buildPacket } from '../src/utils/crc16';

describe('PostgreSQL Concurrency & Repository Tests', () => {
  let signalRepo: SignalRepository;
  let receiverRepo: ReceiverRepository;
  let eventRepo: EventRepository;
  let signalService: SignalService;

  beforeEach(async () => {
    await DatabaseManager.resetInstanceForTesting(':memory:');
    signalRepo = new SignalRepository();
    receiverRepo = new ReceiverRepository();
    eventRepo = new EventRepository();
    signalService = new SignalService(signalRepo, receiverRepo, eventRepo);
  });

  it('should handle concurrent packet ingestion for different signals without collision', async () => {
    const packets = [
      buildPacket('1', 'SIG001', 'GREEN', 1, 'ASPECT_UPDATE', 0).fullPacket,
      buildPacket('1', 'SIG002', 'YELLOW', 1, 'ASPECT_UPDATE', 0).fullPacket,
      buildPacket('1', 'SIG003', 'RED', 1, 'ASPECT_UPDATE', 0).fullPacket,
      buildPacket('1', 'SIG004', 'GREEN', 1, 'ASPECT_UPDATE', 0).fullPacket
    ];

    const results = await Promise.all(
      packets.map((p, idx) =>
        signalService.ingestPacket({
          rawPacket: p,
          receiverId: `RX00${idx + 1}`
        })
      )
    );

    expect(results.every((r) => r.status === 'ACCEPTED')).toBe(true);

    const signals = await signalRepo.findAll();
    expect(signals.length).toBe(4);

    const totalEvents = await eventRepo.countTotal();
    expect(totalEvents).toBe(4);
  });

  it('should atomically update aspect change timestamp only when aspect genuinely changes', async () => {
    // 1. First packet: RED at t0
    const p1 = buildPacket('1', 'SIG001', 'RED', 1, 'ASPECT_UPDATE', 0).fullPacket;
    const res1 = await signalService.ingestPacket({ rawPacket: p1 });
    const initialAspectChange = res1.signalState.lastAspectChange;

    // Small delay
    await new Promise((resolve) => setTimeout(resolve, 50));

    // 2. Second packet: HEARTBEAT (aspect stays RED)
    const pHb = buildPacket('1', 'SIG001', 'RED', 2, 'HEARTBEAT', 0).fullPacket;
    const res2 = await signalService.ingestPacket({ rawPacket: pHb });

    expect(res2.signalState.lastAspectChange).toBe(initialAspectChange);

    // 3. Third packet: GREEN ASPECT_UPDATE (aspect actually changes)
    await new Promise((resolve) => setTimeout(resolve, 50));
    const pGreen = buildPacket('1', 'SIG001', 'GREEN', 3, 'ASPECT_UPDATE', 0).fullPacket;
    const res3 = await signalService.ingestPacket({ rawPacket: pGreen });

    expect(new Date(res3.signalState.lastAspectChange).getTime()).toBeGreaterThan(
      new Date(initialAspectChange).getTime()
    );
  });

  it('should correctly paginate events via findBySignalId', async () => {
    // Ingest 5 packets
    for (let i = 1; i <= 5; i++) {
      const p = buildPacket('1', 'SIG001', i % 2 === 0 ? 'RED' : 'GREEN', i, 'ASPECT_UPDATE', 0).fullPacket;
      await signalService.ingestPacket({ rawPacket: p });
    }

    const page1 = await eventRepo.findBySignalId('SIG001', { limit: 2, offset: 0 });
    expect(page1.total).toBe(5);
    expect(page1.events.length).toBe(2);
    expect(page1.events[0].packetId).toBe(5);
    expect(page1.events[1].packetId).toBe(4);

    const page2 = await eventRepo.findBySignalId('SIG001', { limit: 2, offset: 2 });
    expect(page2.events.length).toBe(2);
    expect(page2.events[0].packetId).toBe(3);
    expect(page2.events[1].packetId).toBe(2);
  });

  it('should maintain final state at 12 when packet sequence arrives out-of-order (10 -> 12 -> 11)', async () => {
    // 1. Initial packet 10 (GREEN)
    const p10 = buildPacket('1', 'SIG001', 'GREEN', 10, 'ASPECT_UPDATE', 0).fullPacket;
    await signalService.ingestPacket({ rawPacket: p10 });

    // 2. Newer packet 12 (RED)
    const p12 = buildPacket('1', 'SIG001', 'RED', 12, 'ASPECT_UPDATE', 0).fullPacket;
    const res12 = await signalService.ingestPacket({ rawPacket: p12 });
    expect(res12.status).toBe('ACCEPTED');
    expect(res12.signalState.currentAspect).toBe('RED');
    expect(res12.signalState.lastPacketId).toBe(12);

    // 3. Stale packet 11 (YELLOW) arrives late
    const p11 = buildPacket('1', 'SIG001', 'YELLOW', 11, 'ASPECT_UPDATE', 0).fullPacket;
    const res11 = await signalService.ingestPacket({ rawPacket: p11 });
    expect(res11.status).toBe('OUT_OF_ORDER');
    expect(res11.signalState.currentAspect).toBe('RED');
    expect(res11.signalState.lastPacketId).toBe(12);

    const finalSignal = await signalRepo.findById('SIG001');
    expect(finalSignal?.currentAspect).toBe('RED');
    expect(finalSignal?.lastPacketId).toBe(12);
  });

  it('should leave final state at 12 when packets 11 and 12 are submitted concurrently', async () => {
    // Initial packet 10
    const p10 = buildPacket('1', 'SIG001', 'GREEN', 10, 'ASPECT_UPDATE', 0).fullPacket;
    await signalService.ingestPacket({ rawPacket: p10 });

    const p11 = buildPacket('1', 'SIG001', 'YELLOW', 11, 'ASPECT_UPDATE', 0).fullPacket;
    const p12 = buildPacket('1', 'SIG001', 'RED', 12, 'ASPECT_UPDATE', 0).fullPacket;

    // Submit concurrently
    await Promise.all([
      signalService.ingestPacket({ rawPacket: p11 }),
      signalService.ingestPacket({ rawPacket: p12 })
    ]);

    const finalSignal = await signalRepo.findById('SIG001');
    expect(finalSignal?.currentAspect).toBe('RED');
    expect(finalSignal?.lastPacketId).toBe(12);
  });

  it('should allow exactly one authoritative transition and ignore duplicate when 11 and 11 arrive', async () => {
    const p10 = buildPacket('1', 'SIG001', 'GREEN', 10, 'ASPECT_UPDATE', 0).fullPacket;
    await signalService.ingestPacket({ rawPacket: p10 });

    const p11a = buildPacket('1', 'SIG001', 'YELLOW', 11, 'ASPECT_UPDATE', 0).fullPacket;
    const p11b = buildPacket('1', 'SIG001', 'YELLOW', 11, 'ASPECT_UPDATE', 0).fullPacket;

    const resA = await signalService.ingestPacket({ rawPacket: p11a });
    const resB = await signalService.ingestPacket({ rawPacket: p11b });

    expect(resA.status).toBe('ACCEPTED');
    expect(resB.status).toBe('DUPLICATE');

    const finalSignal = await signalRepo.findById('SIG001');
    expect(finalSignal?.currentAspect).toBe('YELLOW');
    expect(finalSignal?.lastPacketId).toBe(11);
  });
});
