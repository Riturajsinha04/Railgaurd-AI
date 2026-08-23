import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { DatabaseManager } from '../src/db/database';
import { buildPacket } from '../src/utils/crc16';

describe('FogSafe REST API Integration Tests (PostgreSQL)', () => {
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    await DatabaseManager.resetInstanceForTesting(':memory:');
    config.transmitterApiKey = '';
    config.receiverApiKey = '';
    app = createApp();
  });

  describe('GET / and GET /api/v1/health', () => {
    it('14. should return system info on root GET /', async () => {
      const res = await request(app).get('/');
      expect(res.status).toBe(200);
      expect(res.body.name).toContain('FogSafe');
      expect(res.body.version).toBe('1.0.0');
    });

    it('14. should return healthy status on GET /api/v1/health', async () => {
      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('healthy');
      expect(res.body.database.connected).toBe(true);
      expect(res.body.database.type).toBe('supabase-postgresql');
      expect(res.body.metrics).toBeDefined();
      expect(typeof res.body.uptimeSeconds).toBe('number');
    });
  });

  describe('Authentication & Security', () => {
    const TEST_TRANSMITTER_KEY = 'test_transmitter_secret_key_123';
    const TEST_ROTATED_KEY = 'test_rotated_key_456';
    const TEST_RECEIVER_KEY = 'test_receiver_read_key_789';

    it('11. should reject unauthorized packet ingestion when API key is required and missing', async () => {
      config.transmitterApiKey = TEST_TRANSMITTER_KEY;

      const packet = '1|SIG001|GREEN|8|HEARTBEAT|0|2446';
      const res = await request(app)
        .post('/api/v1/ingest/packet')
        .send({ packet });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('MISSING_CREDENTIALS');
    });

    it('11. should reject unauthorized packet ingestion with invalid API key', async () => {
      config.transmitterApiKey = TEST_TRANSMITTER_KEY;

      const packet = '1|SIG001|GREEN|8|HEARTBEAT|0|2446';
      const res = await request(app)
        .post('/api/v1/ingest/packet')
        .set('X-API-Key', 'invalid_unauthorized_key')
        .send({ packet });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('12. should accept authorized packet ingestion via X-API-Key header', async () => {
      config.transmitterApiKey = TEST_TRANSMITTER_KEY;

      const packet = '1|SIG001|GREEN|8|HEARTBEAT|0|2446';
      const res = await request(app)
        .post('/api/v1/ingest/packet')
        .set('X-API-Key', TEST_TRANSMITTER_KEY)
        .send({ packet });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('ACCEPTED');
    });

    it('12. should accept authorized packet ingestion via Authorization: Bearer header', async () => {
      config.transmitterApiKey = TEST_TRANSMITTER_KEY;

      const packet = '1|SIG001|GREEN|8|HEARTBEAT|0|2446';
      const res = await request(app)
        .post('/api/v1/ingest/packet')
        .set('Authorization', `Bearer ${TEST_TRANSMITTER_KEY}`)
        .send({ packet });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('ACCEPTED');
    });

    it('12. should support key rotation (accepting both current and rotated keys)', async () => {
      config.transmitterApiKey = `${TEST_TRANSMITTER_KEY},${TEST_ROTATED_KEY}`;

      const packet1 = buildPacket(1, 'SIG001', 'GREEN', 1, 'ASPECT_UPDATE', 0).fullPacket;
      const res1 = await request(app)
        .post('/api/v1/ingest/packet')
        .set('X-API-Key', TEST_TRANSMITTER_KEY)
        .send({ packet: packet1 });
      expect(res1.status).toBe(200);

      const packet2 = buildPacket(1, 'SIG001', 'YELLOW', 2, 'ASPECT_UPDATE', 0).fullPacket;
      const res2 = await request(app)
        .post('/api/v1/ingest/packet')
        .set('X-API-Key', TEST_ROTATED_KEY)
        .send({ packet: packet2 });
      expect(res2.status).toBe(200);
    });

    it('11 & 12. should enforce receiver read key when RECEIVER_API_KEY is configured', async () => {
      config.receiverApiKey = TEST_RECEIVER_KEY;

      // Seed a signal
      const p = buildPacket(1, 'SIG001', 'RED', 1, 'ASPECT_UPDATE', 0).fullPacket;
      await request(app).post('/api/v1/ingest/packet').send({ packet: p });

      // Request without key -> 401
      const resUnauth = await request(app).get('/api/v1/signals/SIG001');
      expect(resUnauth.status).toBe(401);

      // Request with valid key -> 200
      const resAuth = await request(app)
        .get('/api/v1/signals/SIG001')
        .set('X-API-Key', TEST_RECEIVER_KEY);
      expect(resAuth.status).toBe(200);
      expect(resAuth.body.data.currentAspect).toBe('RED');
    });
  });

  describe('POST /api/v1/ingest/packet - Packet Ingestion & Validation', () => {
    it('1. should ingest valid raw packet successfully', async () => {
      const packet = '1|SIG001|GREEN|8|HEARTBEAT|0|2446';
      const res = await request(app)
        .post('/api/v1/ingest/packet')
        .set('X-Receiver-Id', 'RX001')
        .send({ packet });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('ACCEPTED');
      expect(res.body.data.signalId).toBe('SIG001');
      expect(res.body.data.aspect).toBe('GREEN');
      expect(res.body.data.packetId).toBe(8);
      expect(res.body.data.messageType).toBe('HEARTBEAT');
    });

    it('1. should accept rawPacket field as well', async () => {
      const built = buildPacket('1', 'SIG002', 'YELLOW', 1, 'ASPECT_UPDATE', 0);
      const res = await request(app)
        .post('/api/v1/ingest/packet')
        .send({ rawPacket: built.fullPacket });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.signalId).toBe('SIG002');
      expect(res.body.data.aspect).toBe('YELLOW');
    });

    it('2. should reject packet with invalid CRC', async () => {
      const badPacket = '1|SIG001|GREEN|8|HEARTBEAT|0|0000';
      const res = await request(app)
        .post('/api/v1/ingest/packet')
        .send({ packet: badPacket });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INVALID_PACKET');
      expect(res.body.error.message).toContain('CRC-16-CCITT mismatch');
    });

    it('3. should reject malformed packet format', async () => {
      const res = await request(app)
        .post('/api/v1/ingest/packet')
        .send({ packet: 'MALFORMED|PACKET' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INVALID_PACKET');
    });

    it('4. should reject invalid aspect (e.g. BLUE)', async () => {
      const badAspectPacket = '1|SIG001|BLUE|1|ASPECT_UPDATE|0|79BB';
      const res = await request(app)
        .post('/api/v1/ingest/packet')
        .send({ packet: badAspectPacket });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toContain('Invalid Signal Aspect');
    });

    it('5. should reject wrong / invalid signal ID format', async () => {
      const badSignalPacket = '1|SIG$$$INVALID|GREEN|1|ASPECT_UPDATE|0|0000';
      const res = await request(app)
        .post('/api/v1/ingest/packet')
        .send({ packet: badSignalPacket });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toContain('Invalid Signal ID format');
    });

    it('6. should handle duplicate packets idempotently without failing', async () => {
      const built = buildPacket('1', 'SIG001', 'GREEN', 5, 'ASPECT_UPDATE', 0);

      // First submission
      const res1 = await request(app)
        .post('/api/v1/ingest/packet')
        .send({ packet: built.fullPacket });
      expect(res1.status).toBe(200);
      expect(res1.body.data.status).toBe('ACCEPTED');

      // Duplicate submission
      const res2 = await request(app)
        .post('/api/v1/ingest/packet')
        .send({ packet: built.fullPacket });
      expect(res2.status).toBe(200);
      expect(res2.body.data.status).toBe('DUPLICATE');
    });

    it('7. should flag out-of-order minor jitter packets', async () => {
      const p1 = buildPacket(1, 'SIG001', 'RED', 25, 'ASPECT_UPDATE', 0).fullPacket;
      await request(app).post('/api/v1/ingest/packet').send({ packet: p1 });

      const pOld = buildPacket(1, 'SIG001', 'YELLOW', 24, 'ASPECT_UPDATE', 0).fullPacket;
      const res = await request(app).post('/api/v1/ingest/packet').send({ packet: pOld });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('OUT_OF_ORDER');
    });

    it('8. should update current state when newer aspect update arrives', async () => {
      const p1 = buildPacket(1, 'SIG001', 'GREEN', 1, 'ASPECT_UPDATE', 0).fullPacket;
      await request(app).post('/api/v1/ingest/packet').send({ packet: p1 });

      const p2 = buildPacket(1, 'SIG001', 'RED', 2, 'ASPECT_UPDATE', 0).fullPacket;
      const res = await request(app).post('/api/v1/ingest/packet').send({ packet: p2 });

      expect(res.status).toBe(200);
      expect(res.body.data.aspect).toBe('RED');
      expect(res.body.data.signalState.currentAspect).toBe('RED');
    });

    it('9 & 10. heartbeat should update liveness without incorrectly overwriting aspect', async () => {
      // 1. Establish RED
      const pRed = buildPacket(1, 'SIG001', 'RED', 10, 'ASPECT_UPDATE', 0).fullPacket;
      await request(app).post('/api/v1/ingest/packet').send({ packet: pRed });

      // 2. Heartbeat arrives with packet ID 11
      const pHb = buildPacket(1, 'SIG001', 'GREEN', 11, 'HEARTBEAT', 0).fullPacket;
      const res = await request(app).post('/api/v1/ingest/packet').send({ packet: pHb });

      expect(res.status).toBe(200);
      expect(res.body.data.signalState.currentAspect).toBe('RED'); // Aspect preserved
      expect(res.body.data.signalState.lastPacketId).toBe(11);
    });
  });

  describe('Signals & Receiver State APIs', () => {
    beforeEach(async () => {
      const p1 = buildPacket('1', 'SIG001', 'RED', 1, 'ASPECT_UPDATE', 0).fullPacket;
      const p2 = buildPacket('1', 'SIG002', 'GREEN', 10, 'ASPECT_UPDATE', 0).fullPacket;
      await request(app).post('/api/v1/ingest/packet').send({ packet: p1 });
      await request(app).post('/api/v1/ingest/packet').send({ packet: p2 });
    });

    it('13. receiver can retrieve all signals state', async () => {
      const res = await request(app).get('/api/v1/signals');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.count).toBe(2);
    });

    it('13. receiver can retrieve specific signal state', async () => {
      const res = await request(app).get('/api/v1/signals/SIG001');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.signalId).toBe('SIG001');
      expect(res.body.data.currentAspect).toBe('RED');
    });

    it('13. receiver can retrieve signal status summary', async () => {
      const res = await request(app).get('/api/v1/signals/SIG001/status');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.signalId).toBe('SIG001');
      expect(res.body.data.currentAspect).toBe('RED');
      expect(res.body.data.status).toBe('ONLINE');
      expect(res.body.data.latestEvent).toBeDefined();
    });
  });
});
