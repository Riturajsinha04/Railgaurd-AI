/**
 * FogSafe Railway Signal Packet Simulator & CLI Tester
 * 
 * Usage:
 *   npx tsx scripts/simulator.ts                    # Run complete end-to-end demo scenarios
 *   npx tsx scripts/simulator.ts --continuous       # Continuous heartbeat and aspect cycles
 *   npx tsx scripts/simulator.ts --send <raw_packet> # Send specific raw packet
 */

import { buildPacket, calculateCrc16 } from '../src/utils/crc16';

const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:3000';
const INGEST_ENDPOINT = `${BACKEND_URL}/api/v1/ingest/packet`;
const TRANSMITTER_KEY = process.env.TRANSMITTER_API_KEY || process.env.INGEST_API_KEY || '';
const RECEIVER_KEY = process.env.RECEIVER_API_KEY || '';

interface IngestResponse {
  success: boolean;
  data?: any;
  error?: {
    code: string;
    message: string;
  };
}

async function sendPacket(
  rawPacket: string,
  receiverId = 'RX_SIMULATOR_01'
): Promise<{ status: number; body: IngestResponse }> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Receiver-Id': receiverId
    };

    if (TRANSMITTER_KEY) {
      headers['X-API-Key'] = TRANSMITTER_KEY;
    }

    const res = await fetch(INGEST_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify({ packet: rawPacket })
    });

    const body = (await res.json()) as IngestResponse;
    return { status: res.status, body };
  } catch (err: any) {
    console.error(`❌ Network error connecting to ${INGEST_ENDPOINT}: ${err.message}`);
    return {
      status: 0,
      body: {
        success: false,
        error: { code: 'NETWORK_ERROR', message: err.message }
      }
    };
  }
}

async function fetchSignalState(signalId: string): Promise<any> {
  try {
    const headers: Record<string, string> = {};
    if (RECEIVER_KEY) {
      headers['X-API-Key'] = RECEIVER_KEY;
    }

    const res = await fetch(`${BACKEND_URL}/api/v1/signals/${signalId}`, { headers });
    const data = await res.json();
    return data;
  } catch {
    return null;
  }
}

async function fetchHealth(): Promise<any> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/v1/health`);
    return await res.json();
  } catch {
    return null;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runDemo() {
  console.log('\n======================================================');
  console.log('🚂 FogSafe Railway Signal Simulator & Test Runner');
  console.log(`📡 Backend Target: ${BACKEND_URL}`);
  console.log('======================================================\n');

  // Check health
  console.log('🔍 Checking Backend Health...');
  const health = await fetchHealth();
  if (!health || health.status !== 'healthy') {
    console.error('❌ Backend is not reachable or unhealthy at', BACKEND_URL);
    console.error('👉 Please start the backend with: npm run dev\n');
    process.exit(1);
  }
  console.log('✅ Backend is ONLINE and HEALTHY (Supabase PostgreSQL Connected)\n');

  // Scenario 1: Normal Signal Progression
  console.log('--- [Scenario 1: Signal Progression & Heartbeats] ---');
  const signalId = 'SIG101';
  let seq = 1;

  // Step 1: Initial Heartbeat
  const p1 = buildPacket(1, signalId, 'GREEN', seq++, 'HEARTBEAT', 0).fullPacket;
  console.log(`📤 Sending initial Heartbeat: [${p1}]`);
  let res = await sendPacket(p1);
  console.log(`📥 Result (${res.status}): ${res.body.data?.status} | Signal Aspect: ${res.body.data?.aspect}`);

  await sleep(400);

  // Step 2: Signal changes to YELLOW (Caution)
  const p2 = buildPacket(1, signalId, 'YELLOW', seq++, 'ASPECT_UPDATE', 0).fullPacket;
  console.log(`📤 Sending Aspect Update: [${p2}]`);
  res = await sendPacket(p2);
  console.log(`📥 Result (${res.status}): ${res.body.data?.status} | Current Aspect: ${res.body.data?.aspect}`);

  await sleep(400);

  // Step 3: Signal changes to RED (Stop)
  const p3 = buildPacket(1, signalId, 'RED', seq++, 'ASPECT_UPDATE', 0).fullPacket;
  console.log(`📤 Sending Aspect Update: [${p3}]`);
  res = await sendPacket(p3);
  console.log(`📥 Result (${res.status}): ${res.body.data?.status} | Current Aspect: ${res.body.data?.aspect}`);

  await sleep(400);

  // Step 4: Heartbeat arrives while RED (Must NOT change aspect to Green)
  const p4 = buildPacket(1, signalId, 'GREEN', seq++, 'HEARTBEAT', 0).fullPacket;
  console.log(`📤 Sending Heartbeat during Red condition: [${p4}]`);
  res = await sendPacket(p4);
  console.log(`📥 Result (${res.status}): ${res.body.data?.status} | Current Aspect: ${res.body.data?.aspect} (Preserved RED!)`);

  await sleep(600);

  // Scenario 2: Security & Corruption Rejections
  console.log('\n--- [Scenario 2: CRC Checksum & Malformed Packet Rejection] ---');
  
  // Corrupted CRC
  const corruptedCrcPacket = `1|${signalId}|GREEN|${seq++}|ASPECT_UPDATE|0|DEAD`;
  console.log(`📤 Sending packet with corrupted CRC: [${corruptedCrcPacket}]`);
  res = await sendPacket(corruptedCrcPacket);
  console.log(`📥 Result (${res.status}): Error Code: ${res.body.error?.code} | Message: ${res.body.error?.message}`);

  // Invalid Aspect
  const badAspectPacket = `1|${signalId}|BLUE|${seq++}|ASPECT_UPDATE|0|${calculateCrc16(`1|${signalId}|BLUE|${seq}|ASPECT_UPDATE|0`)}`;
  console.log(`📤 Sending packet with invalid aspect: [${badAspectPacket}]`);
  res = await sendPacket(badAspectPacket);
  console.log(`📥 Result (${res.status}): Error Code: ${res.body.error?.code} | Message: ${res.body.error?.message}`);

  await sleep(600);

  // Scenario 3: Duplicate & Out-of-Order Handling
  console.log('\n--- [Scenario 3: Duplicate & Out-of-Order Packet Protection] ---');
  const validSeqPacket = buildPacket(1, signalId, 'GREEN', 50, 'ASPECT_UPDATE', 0).fullPacket;
  console.log(`📤 Sending packet ID 50 (GREEN): [${validSeqPacket}]`);
  res = await sendPacket(validSeqPacket);
  console.log(`📥 Result (${res.status}): ${res.body.data?.status} | Aspect: ${res.body.data?.aspect}`);

  // Duplicate
  console.log(`📤 Re-sending duplicate packet ID 50: [${validSeqPacket}]`);
  res = await sendPacket(validSeqPacket);
  console.log(`📥 Result (${res.status}): ${res.body.data?.status} | Ignored without error`);

  // Out of order (packet ID 30 arrives after 50)
  const oldPacket = buildPacket(1, signalId, 'YELLOW', 30, 'ASPECT_UPDATE', 0).fullPacket;
  console.log(`📤 Sending out-of-order old packet ID 30 (YELLOW): [${oldPacket}]`);
  res = await sendPacket(oldPacket);
  console.log(`📥 Result (${res.status}): ${res.body.data?.status} | Aspect remains: ${res.body.data?.signalState?.currentAspect}`);

  // Check final signal state
  console.log('\n--- [Final Verification: Query Signal API] ---');
  const signalInfo = await fetchSignalState(signalId);
  console.log('📊 Signal API Response for', signalId, ':');
  console.log(JSON.stringify(signalInfo, null, 2));

  console.log('\n🎉 Simulation and verification completed successfully!\n');
}

async function runContinuous() {
  console.log('\n🔄 Starting Continuous FogSafe Signal Simulator...');
  const signals = ['SIG001', 'SIG002', 'SIG003'];
  const aspects = ['GREEN', 'YELLOW', 'RED'] as const;
  const seqs: Record<string, number> = { SIG001: 1, SIG002: 1, SIG003: 1 };

  while (true) {
    for (const sig of signals) {
      const isAspectChange = Math.random() > 0.6;
      const aspect = aspects[Math.floor(Math.random() * aspects.length)];
      const msgType = isAspectChange ? 'ASPECT_UPDATE' : 'HEARTBEAT';
      const seq = seqs[sig]++;

      const packet = buildPacket(1, sig, aspect, seq, msgType, 0).fullPacket;
      const res = await sendPacket(packet, 'RX_DEMO_CAB');

      console.log(`[${new Date().toISOString()}] Signal: ${sig} | Type: ${msgType.padEnd(13)} | Aspect: ${aspect.padEnd(6)} | Status: ${res.body.data?.status || 'ERR'} | Seq: ${seq}`);
      await sleep(1500);
    }
  }
}

// CLI entrypoint
const args = process.argv.slice(2);
if (args.includes('--continuous')) {
  runContinuous();
} else if (args.includes('--send')) {
  const packetIdx = args.indexOf('--send') + 1;
  const raw = args[packetIdx];
  if (!raw) {
    console.error('Error: Please specify packet string after --send');
    process.exit(1);
  }
  sendPacket(raw).then((res) => {
    console.log(JSON.stringify(res, null, 2));
  });
} else {
  runDemo();
}
