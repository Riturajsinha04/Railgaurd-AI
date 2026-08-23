import express from "express";
import http from "http";
import { randomUUID } from "crypto";
import { Server } from "socket.io";
import cors from "cors";
import { GoogleGenAI } from "@google/genai";
import { SIMULATION_STEPS } from "./src/data/simulationState.js";
const app = express();
const server = http.createServer(app);
const corsOptions = {
  origin: ["http://localhost:5173"],
  methods: ["GET", "POST"]
};
app.use(cors(corsOptions));
app.use(express.json());
const io = new Server(server, {
  cors: corsOptions
});
const gemini = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
let currentSimStep = 0;
let globalAspect = "GREEN";
let globalSpeed = 75;
const state = {
  freightTrains: {
    F99: {
      recorded_context: {
        client: "Apollo Pharma",
        max_acceptable_delay_mins: 20
      }
    }
  },
  seats: {
    A1: "empty",
    A2: "empty",
    A3: "claimed",
    A4: "sos",
    B1: "empty",
    B2: "empty",
    B3: "empty",
    B4: "empty",
    C1: "empty",
    C2: "empty",
    C3: "empty",
    C4: "empty",
    C5: "empty",
    C6: "empty"
  },
  seatMeta: {
    A3: { passengerName: "Vikram Malhotra", pnr: "1234567890", foodOrder: null },
    A4: { passengerName: "Ananya Roy", pnr: "12345", foodOrder: null }
  },
  passenger_context: {
    A1: { gender: "M", age: 25, quota: "GN", berth: "Upper" },
    A2: { gender: "F", age: 68, quota: "SS", berth: "Lower" },
    A3: { gender: "F", age: 24, quota: "LD", berth: "Middle" }
  },
  trains: {
    "F99": {
      type: "Freight",
      status: "Moving",
      recorded_context: {
        client: "Apollo Pharma",
        max_acceptable_delay_mins: 20,
        penalty_per_min: 5e3
      }
    }
  },
  telemetry: {
    speed: 78,
    visibility: "< 45m",
    signalState: "GREEN",
    signal: "GREEN",
    sector: "100KM NORTH BLOCK",
    zone: "Fog Zone 3 - Northern Corridor",
    timestamp: "12:00:00"
  },
  aiAdvice: "Track sector clear. Normal line speed authorized. Maintain 433MHz LoRa link."
};
const pnrDatabase = {
  "1111111111": { passengerName: "Arjun Mehta", gender: "M", age: 25, quota: "GN", coach: "S1", seat: "A1", berth: "Upper", persona: "General" },
  "2222222222": { passengerName: "Shanti Kapoor", gender: "F", age: 68, quota: "SS", coach: "S1", seat: "A2", berth: "Lower", persona: "Senior" },
  "3333333333": { passengerName: "Nisha Verma", gender: "F", age: 28, quota: "MED-PREG", coach: "S2", seat: "B1", berth: "Lower", persona: "Pregnant" },
  "4444444444": { passengerName: "Rakesh Singh", gender: "M", age: 45, quota: "MED-PATIENT", coach: "S2", seat: "B2", berth: "Middle", persona: "Patient" },
  "5555555555": { passengerName: "Kavya Iyer", gender: "F", age: 31, quota: "GN", coach: "B1", seat: "C5", berth: "Middle", persona: "Standard" },
  "6666666666": { passengerName: "Mohit Bansal", gender: "M", age: 34, quota: "GN", coach: "B1", seat: "C6", berth: "Side Upper", persona: "Standard" },
  "7777777777": { passengerName: "Farah Khan", gender: "F", age: 39, quota: "GN", coach: "S2", seat: "B3", berth: "Upper", persona: "Standard" },
  "8888888888": { passengerName: "Dev Patel", gender: "M", age: 52, quota: "GN", coach: "S2", seat: "B4", berth: "Side Lower", persona: "Standard" },
  "9999999999": { passengerName: "Anita Das", gender: "F", age: 42, quota: "GN", coach: "B1", seat: "C1", berth: "Lower", persona: "Standard" },
  "1010101010": { passengerName: "Vivek Rao", gender: "M", age: 29, quota: "GN", coach: "B1", seat: "C2", berth: "Middle", persona: "Standard" },
  "1212121212": { passengerName: "Meera Joshi", gender: "F", age: 36, quota: "GN", coach: "B1", seat: "C3", berth: "Upper", persona: "Standard" },
  "1313131313": { passengerName: "Sanjay Nair", gender: "M", age: 47, quota: "GN", coach: "B1", seat: "C4", berth: "Side Lower", persona: "Standard" },
  "1234567890": { passengerName: "Rahul Sharma", gender: "M", age: 30, quota: "GN", coach: "S1", seat: "A3", berth: "Upper", persona: "General" },
  "12345": { passengerName: "Priya Patel", gender: "F", age: 26, quota: "GN", coach: "S1", seat: "A4", berth: "Lower", persona: "General" }
};
const connectedPassengers = {};
const pendingCrossCoachSwaps = {};
const generateSeatMap = () => {
  const seatMap = {
    A1: "empty",
    A2: "empty",
    A3: "empty",
    A4: "empty",
    B1: "empty",
    B2: "empty",
    B3: "empty",
    B4: "empty",
    C1: "empty",
    C2: "empty",
    C3: "empty",
    C4: "empty",
    C5: "empty",
    C6: "empty"
  };
  Object.keys(seatMap).forEach((seatId) => {
    seatMap[seatId] = state.seats[seatId] || "empty";
  });
  return seatMap;
};
const findSocketIdByPnr = (pnr) => Object.keys(connectedPassengers).find((socketId) => connectedPassengers[socketId] === pnr);
function getFormattedTime() {
  const now = /* @__PURE__ */ new Date();
  return now.toTimeString().split(" ")[0];
}
const MOCK_REROUTE_PLAYBOOKS = [
  { maxHold: 25, via: "Loop Line 1 — Kurukshetra Rolling Overtake", addedTransitMins: 4, instruction: "Hold the freight at reduced speed and release it through Loop Line 1 after the passenger express clears the block." },
  { maxHold: 35, via: "Loop Line 2 — Gradient-Safe Regulation", addedTransitMins: 8, instruction: "Regulate the freight into Loop Line 2 before the gradient, preserving a rolling restart and protecting the main-line window." },
  { maxHold: 60, via: "Panipat Freight Siding — Priority Recovery Plan", addedTransitMins: 16, instruction: "Stage the freight at Panipat Siding, then release it behind the cleared passenger corridor with an updated recovery slot." }
];
function selectConflictForDelay(delayMins) {
  // Tie each escalation tier to a different, concrete event in the demo timeline.
  // This makes 25, 40, and 50-minute dispatches demonstrably use different network facts.
  const targetStep = delayMins <= 29 ? 1 : delayMins <= 44 ? 2 : 4;
  return SIMULATION_STEPS.find((step) => step.step === targetStep)
    || SIMULATION_STEPS[targetStep - 1]
    || SIMULATION_STEPS[0];
}
function buildDemoFreightResolution(trainId, maxDelay, requestedDelay = maxDelay + 1, randomConflict) {
  const selected = MOCK_REROUTE_PLAYBOOKS.find((playbook) => requestedDelay <= playbook.maxHold)
    || MOCK_REROUTE_PLAYBOOKS[MOCK_REROUTE_PLAYBOOKS.length - 1];
  const conflictTitle = randomConflict?.title || "live corridor conflict";
  const bottleneck = randomConflict?.activeBottleneck || "the active corridor bottleneck";
  const avoidedPenalty = Math.max(0, requestedDelay - maxDelay) * 5000;
  const tier = requestedDelay <= 29 ? "minor local maneuver" : requestedDelay <= 44 ? "moderate network reroute" : "aggressive priority-recovery maneuver";
  const conflictAction = randomConflict?.geminiTriageAdvice?.action || "OCC conflict resolution";
  return {
    resolution: `${requestedDelay}-minute ${tier} for “${conflictTitle}”: ${selected.instruction} This applies the mock timeline's ${conflictAction} response at ${bottleneck}, avoiding ₹${avoidedPenalty.toLocaleString("en-IN")} of SLA exposure.`,
    suggested_route: {
      via: selected.via,
      added_transit_mins: selected.addedTransitMins,
      sla_preserved: true,
      penalty_incurred: 0
    },
    source: "hold-aware-mock"
  };
}
async function requestFreightAiResolution({ trainId, context, maxDelay }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    return buildDemoFreightResolution(trainId, maxDelay);
  }
  const model = process.env.GEMINI_MODEL || "gemini-3.7-flash";
  const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || 12e3;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const prompt = [
    "You are a railway freight OCC routing advisor.",
    `Train: ${trainId}`,
    `Client: ${context.client}`,
    `Maximum acceptable delay: ${maxDelay} minutes.`,
    "Provide a concise, operationally safe alternative route that preserves the SLA."
  ].join("\n");
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }]
        }),
        signal: controller.signal
      }
    );
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(payload?.error?.message || `Gemini request failed with HTTP ${response.status}`);
    }
    const resolution = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text).filter(Boolean).join("\n").trim();
    if (!resolution) {
      throw new Error("Gemini returned no usable resolution.");
    }
    return {
      resolution,
      suggested_route: null,
      source: "gemini"
    };
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(`Gemini request timed out after ${timeoutMs}ms.`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
const RED_ADVISORY_FALLBACK = "RED aspect detected. Reduce to a controlled stop and accept the Loop Line 2 diversion when cleared by OCC.";
async function callRailGuardAI(scenario, data) {
  const apiKey = process.env.GEMINI_API_KEY;
  const fallback = scenario === "FOG_MITIGATION" ? { resolution: RED_ADVISORY_FALLBACK, suggested_route: { via: "Loop Line 2" }, source: "safety-fallback" } : buildDemoFreightResolution(data.trainId || "F99", data.maxDelay || 20, data.requestedDelay, data.randomConflict);
  if (!apiKey) return { ...fallback, scenario };
  const controller = new AbortController();
  const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || 12e3;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const prompt = [
    "You are RailGuard AI, a railway safety and OCC routing advisor.",
    "Return only valid JSON with keys: resolution, suggested_route, and source.",
    "SCENARIO=" + scenario,
    "DATA=" + JSON.stringify(data),
    "CONFLICT_DESCRIPTION=" + (data?.randomConflict?.description || "No dynamic conflict supplied."),
    "ACTIVE_BOTTLENECK=" + (data?.randomConflict?.activeBottleneck || "No active bottleneck supplied."),
    "Provide a specific safe routing solution for the active conflict while preserving the freight SLA where possible."
  ].join("\n");
  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(process.env.GEMINI_MODEL || "gemini-3.7-flash") + ":generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" }
        }),
        signal: controller.signal
      }
    );
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error(payload?.error?.message || "Gemini request failed.");
    const jsonText = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text).filter(Boolean).join("\n").trim();
    const result = JSON.parse(jsonText);
    if (!result || typeof result !== "object" || Array.isArray(result)) {
      throw new Error("Gemini returned invalid JSON.");
    }
    return { ...result, scenario, source: result.source || "gemini" };
  } finally {
    clearTimeout(timeout);
  }
}
async function requestDynamicOccResolution(mismatchData, randomConflict) {
  const apiKey = process.env.GEMINI_API_KEY;
  const delay = mismatchData.requested_delay_mins;
  const llmPrompt = `You are an autonomous railway orchestration AI. An operator is attempting to halt Freight Train F99 for exactly ${delay} minutes, breaching its ${mismatchData.max_acceptable_delay_mins}-minute SLA.

Current Live Bottleneck: ${randomConflict.description}.
Active Constraint: ${randomConflict.activeBottleneck}.
Mock Timeline Action: ${randomConflict.geminiTriageAdvice?.action || "No action supplied"}.
Operational Evidence: ${randomConflict.driver_portal_messages?.map(({ message }) => message).join(" | ") || randomConflict.description}.

Generate a short, unique 2-sentence alternative routing strategy to avoid the penalty.
CRITICAL RULE: The strategy MUST scale based on the severity of the ${delay}-minute delay:
- If the delay is under 30 mins: Suggest a minor loop-line bypass or rolling overtake without stopping.
- If the delay is 30-45 mins: Suggest a moderate network reroute, such as a parallel freight corridor or early siding.
- If the delay is over 45 mins: Suggest an extreme maneuver, such as reversing train priority, utilizing bidirectional tracks, or a long-distance detour.

The two sentences MUST explicitly name "${randomConflict.title}" and "${randomConflict.activeBottleneck}", and use one fact from the Operational Evidence. Do not reuse a local-maneuver recommendation for a moderate or aggressive delay. Based on the ${delay}-minute severity and the active bottleneck, output the raw text advisory. Do not output JSON.`;

  if (!apiKey) {
    return buildDemoFreightResolution(mismatchData.trainId, mismatchData.max_acceptable_delay_mins, delay, randomConflict).resolution;
  }

  const controller = new AbortController();
  const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || 12e3;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(process.env.GEMINI_MODEL || "gemini-3.7-flash") + ":generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: llmPrompt }] }],
          generationConfig: { temperature: 0.7 }
        }),
        signal: controller.signal
      }
    );
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error(payload?.error?.message || "Gemini request failed.");
    const advisory = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text).filter(Boolean).join("\n").trim();
    if (!advisory) throw new Error("Gemini returned no usable advisory.");
    return advisory;
  } finally {
    clearTimeout(timeout);
  }
}
setInterval(async () => {
  try {
    const response = await fetch("https://iot-railway.onrender.com/api/v1/signals/SIG001/status", {
      headers: { "X-API-Key": process.env.RECEIVER_API_KEY || "38f3943247bdd7e617cb12ca745cf0464b6b777170243b8088b89e519e9d9c79" }
    });
    if (!response.ok) throw new Error(`HTTP error! status: `);

    const json = await response.json();
    const newAspect = json.data.status === "OFFLINE" ? "RED" : json.data.currentAspect;

    if (newAspect === "GREEN") {
      globalSpeed = 70 + Math.floor(Math.random() * 11);
    } else if (newAspect === "YELLOW") {
      globalSpeed = 20 + Math.floor(Math.random() * 11);
    } else {
      globalSpeed = Math.max(0, globalSpeed - 2);
    }

    globalAspect = newAspect;
    console.log("[HARDWARE SYNC] Aspect received:", newAspect);
    io.emit("global_telemetry", { aspect: newAspect, speed: globalSpeed });
  } catch (error) {
    console.error("[HARDWARE SYNC ERROR] Polling failed:", error.message);
  }
}, 1000);
function handleLogin(req, res) {
  const { pnr } = req.body;
  if (!pnr || !pnrDatabase[pnr]) {
    return res.status(401).json({ ok: false, error: "Invalid PNR. Please verify ticket." });
  }
  const passenger = pnrDatabase[pnr];
  return res.json({
    ok: true,
    passengerName: passenger.passengerName,
    assignment: { coach: passenger.coach, seat: passenger.seat, berth: passenger.berth }
  });
}
app.post("/login", handleLogin);
app.post("/api/login", handleLogin);
function handleTelemetry(req, res) {
  const { speed, visibility, signalState, signal, sector, zone, timestamp } = req.body;
  const currentSignal = signalState || signal || state.telemetry.signalState;
  state.telemetry = {
    speed: speed !== void 0 ? speed : currentSignal === "RED" ? 0 : 78,
    visibility: visibility || state.telemetry.visibility,
    signalState: currentSignal,
    signal: currentSignal,
    sector: sector || state.telemetry.sector,
    zone: zone || sector || state.telemetry.zone,
    timestamp: timestamp || getFormattedTime()
  };
  io.emit("telemetry_update", state.telemetry);
  if (currentSignal === "RED") {
    state.aiAdvice = `CRITICAL ALERT: Emergency RED aspect in ${state.telemetry.sector}. Initiate 100% pneumatic braking. Reroute via Loop Line 2.`;
    io.emit("ai_advice_update", {
      text: state.aiAdvice,
      advice: state.aiAdvice,
      conflictId: "ALRT-" + Date.now().toString().slice(-4)
    });
  } else if (currentSignal === "GREEN" && state.aiAdvice.includes("CRITICAL ALERT")) {
    state.aiAdvice = "Track sector clear. Normal line speed authorized. Maintain 433MHz LoRa link.";
    io.emit("ai_advice_update", {
      text: state.aiAdvice,
      advice: state.aiAdvice,
      conflictId: null
    });
  }
  return res.json({ ok: true, telemetry: state.telemetry, aiAdvice: state.aiAdvice });
}
app.post("/telemetry", handleTelemetry);
app.post("/api/telemetry", handleTelemetry);
function handleAiAdvice(req, res) {
  const { advice, text, conflictId } = req.body;
  const newAdvice = advice || text;
  if (!newAdvice) {
    return res.status(400).json({ error: "Missing advice or text payload" });
  }
  state.aiAdvice = newAdvice;
  io.emit("ai_advice_update", {
    text: state.aiAdvice,
    advice: state.aiAdvice,
    conflictId: conflictId || "AI-" + Date.now().toString().slice(-4)
  });
  return res.json({ ok: true, aiAdvice: state.aiAdvice });
}
app.post("/ai-advice", handleAiAdvice);
app.post("/api/ai-advice", handleAiAdvice);
function handleGetState(req, res) {
  res.json({
    seats: generateSeatMap(),
    seatMeta: state.seatMeta,
    passengerManifest: pnrDatabase,
    telemetry: state.telemetry,
    aiAdvice: state.aiAdvice
  });
}
app.get("/state", handleGetState);
app.get("/api/state", handleGetState);
io.on("connection", (socket) => {
  socket.on("error", (error) => {
    console.warn(`Socket error for ${socket.id}:`, error);
  });
  socket.emit("sim_state_update", SIMULATION_STEPS[currentSimStep]);
  socket.on("trigger_sim_step", (stepIndex) => {
    const nextStepIndex = Number(stepIndex);
    if (!Number.isInteger(nextStepIndex) || nextStepIndex < 0 || nextStepIndex >= SIMULATION_STEPS.length) {
      return;
    }
    currentSimStep = nextStepIndex;
    io.emit("sim_state_update", SIMULATION_STEPS[currentSimStep]);
  });
  socket.emit("state_update", {
    seats: generateSeatMap(),
    seatMeta: state.seatMeta,
    passengerManifest: pnrDatabase,
    telemetry: state.telemetry,
    aiAdvice: { text: state.aiAdvice, advice: state.aiAdvice }
  });
  socket.emit("seat_update", generateSeatMap());
  socket.emit("global_telemetry", { aspect: globalAspect, speed: globalSpeed });
  socket.on("request_initial_state", (acknowledge) => {
    const currentState = {
      seats: generateSeatMap(),
      seatMeta: state.seatMeta,
      passengerManifest: pnrDatabase,
      telemetry: state.telemetry,
      aiAdvice: { text: state.aiAdvice, advice: state.aiAdvice }
    };
    socket.emit("state_update", currentState);
    socket.emit("seat_update", currentState.seats);
    if (typeof acknowledge === "function") acknowledge(currentState);
  });
  socket.on("admin_reset_state", () => {
    Object.keys(state.seats).forEach((seatId) => {
      state.seats[seatId] = "empty";
    });
    state.seatMeta = {};
    io.emit("seat_update", generateSeatMap());
  });
  socket.on("login_pnr", (data, acknowledge) => {
    const pnr = typeof data?.pnr === "string" ? data.pnr.trim() : "";
    const passenger = pnrDatabase[pnr];
    if (!passenger) {
      const response2 = { ok: false, error: "Invalid PNR" };
      socket.emit("login_error", { message: "Invalid PNR" });
      socket.emit("pnr_login_result", response2);
      if (typeof acknowledge === "function") acknowledge(response2);
      return;
    }
    connectedPassengers[socket.id] = pnr;
    state.seats[passenger.seat] = "claimed";
    state.seatMeta[passenger.seat] = {
      pnr,
      passengerName: passenger.passengerName,
      foodOrder: state.seatMeta[passenger.seat]?.foodOrder || null
    };
    const response = {
      ok: true,
      pnr,
      passengerName: passenger.passengerName,
      assignment: { coach: passenger.coach, seat: passenger.seat, berth: passenger.berth },
      passengerContext: passenger
    };
    socket.emit("login_success", { passengerInfo: passenger });
    socket.emit("pnr_login_result", response);
    io.emit("seat_update", generateSeatMap());
    if (typeof acknowledge === "function") acknowledge(response);
  });
  socket.on("claim_seat", (data) => {
    const { seatId, pnr, passengerName } = data || {};
    if (!seatId || !Object.hasOwn(state.seats, seatId)) return;
    state.seats[seatId] = "claimed";
    state.seatMeta[seatId] = {
      pnr: pnr || null,
      passengerName: passengerName || "Passenger",
      foodOrder: state.seatMeta[seatId]?.foodOrder || null
    };
    io.emit("seat_update", generateSeatMap());
  });
  socket.on("sos", (data) => {
    const { seatId } = data || {};
    if (!seatId || !Object.hasOwn(state.seats, seatId)) return;
    state.seats[seatId] = "sos";
    io.emit("seat_update", generateSeatMap());
  });
  socket.on("food_order", (data) => {
    const { seatId, items } = data || {};
    if (!seatId || !Object.hasOwn(state.seats, seatId)) return;
    if (!state.seatMeta[seatId]) {
      state.seatMeta[seatId] = { passengerName: "Passenger", pnr: null, foodOrder: null };
    }
    state.seatMeta[seatId].foodOrder = items;
    io.emit("seat_update", generateSeatMap());
  });
  socket.on("request_seat_swap", (data) => {
    const { initiatorSeat, targetSeat } = data || {};
    const initiator_context = state.passenger_context[initiatorSeat];
    const target_context = state.passenger_context[targetSeat];
    if (!initiator_context || !target_context) return;
    const exposed_state = { initiator_context, target_context };
    if (target_context.quota === "LD" && initiator_context.gender === "M") {
      socket.emit("swap_mismatch_warning", {
        status: "Rejected",
        reason: "Ladies Quota protection: a male passenger cannot request a Ladies Quota berth.",
        exposed_state
      });
      return;
    }
    if (target_context.quota === "SS" && target_context.berth === "Lower" && initiator_context.age < 60) {
      socket.emit("swap_mismatch_warning", {
        status: "Rejected",
        reason: "Senior Citizen Protection: a lower berth under Senior Citizen quota cannot be reassigned to a passenger under 60.",
        exposed_state
      });
    }
  });
  socket.on("request_cross_coach_swap", (data) => {
    const { initiatorPnr, targetCoach, targetSeat } = data || {};
    const initiator_context = pnrDatabase[initiatorPnr];
    const targetPnr = Object.keys(pnrDatabase).find((pnr) => {
      const passenger = pnrDatabase[pnr];
      return passenger.coach === targetCoach && passenger.seat === targetSeat;
    });
    const target_context = targetPnr ? pnrDatabase[targetPnr] : null;
    if (!initiator_context || !target_context || connectedPassengers[socket.id] !== initiatorPnr) return;
    const protectedLowerBerth = target_context.berth === "Lower" && (target_context.quota === "SS" || target_context.persona === "Pregnant");
    if (protectedLowerBerth && initiator_context.quota !== target_context.quota) {
      socket.emit("swap_mismatch_warning", {
        status: "Rejected",
        reason: "Regulatory Protection: Cannot solicit lower berths from Senior/Pregnant passengers.",
        exposed_state: { target_context, initiator_context }
      });
      return;
    }
    const targetSocketId = findSocketIdByPnr(targetPnr);
    if (targetSocketId) {
      const swapRequestId = randomUUID();
      pendingCrossCoachSwaps[swapRequestId] = { initiatorPnr, targetPnr };
      io.to(targetSocketId).emit("swap_request_received", {
        swapRequestId,
        initiatorPnr,
        initiatorCoach: initiator_context.coach,
        initiatorSeat: initiator_context.seat,
        targetCoach,
        targetSeat
      });
    }
  });
  socket.on("respond_to_cross_coach_swap", (data) => {
    const { swapRequestId, accepted } = data || {};
    const pendingSwap = pendingCrossCoachSwaps[swapRequestId];
    if (!pendingSwap || connectedPassengers[socket.id] !== pendingSwap.targetPnr) return;
    delete pendingCrossCoachSwaps[swapRequestId];
    const initiatorSocketId = findSocketIdByPnr(pendingSwap.initiatorPnr);
    if (initiatorSocketId) {
      io.to(initiatorSocketId).emit("swap_request_response", {
        swapRequestId,
        accepted: Boolean(accepted)
      });
    }
  });
  socket.on("issue_operator_command", async (data) => {
    console.log("[OCC TRIGGER] Incoming Payload:", data);
    data = data && typeof data === "object" && !Array.isArray(data) ? data : {};
    const delay = data.durationMins || data.requested_delay_mins || 45;
    const payload = data;
    const { trainId } = payload;
    const durationMins = Number(delay);
    const requestId = typeof payload.requestId === "string" && payload.requestId.length <= 128 ? payload.requestId : randomUUID();
    if (typeof trainId !== "string" || !Object.hasOwn(state.trains, trainId)) {
      socket.emit("negotiation_mismatch_warning", {
        error: `Train ${trainId || "unknown"} not found in state.`,
        requestId
      });
      return;
    }
    if (!Number.isInteger(durationMins) || durationMins < 0 || durationMins > 60) {
      socket.emit("negotiation_mismatch_warning", {
        error: "durationMins must be an integer between 0 and 60.",
        requestId
      });
      return;
    }
    const randomConflict = SIMULATION_STEPS[Math.floor(Math.random() * SIMULATION_STEPS.length)];
    const train = state.trains[trainId];
    const ctx = train.recorded_context;
    const maxDelay = ctx.max_acceptable_delay_mins;
    if (durationMins > maxDelay) {
      const excessMins = durationMins - maxDelay;
      const penalty = excessMins * ctx.penalty_per_min;
      const exposed_state = {
        operator_action: {
          trainId,
          requested_delay_mins: durationMins,
          timestamp: getFormattedTime()
        },
        recorded_context: ctx,
        arbitration_result: {
          verdict: "BLOCKED",
          max_allowed_delay_mins: maxDelay,
          excess_mins: excessMins,
          calculated_penalty_inr: penalty,
          penalty_formatted: `\u20B9${penalty.toLocaleString("en-IN")}`
        }
      };
      const mismatchData = {
        trainId,
        context: ctx,
        maxDelay,
        requestedDelay: durationMins,
        max_acceptable_delay_mins: maxDelay,
        requested_delay_mins: durationMins,
        exposed_state,
        randomConflict: {
          step: randomConflict.step,
          title: randomConflict.title,
          description: randomConflict.description,
          activeBottleneck: randomConflict.activeBottleneck || "No active bottleneck recorded",
          geminiTriageAdvice: randomConflict.geminiTriageAdvice,
          driver_portal_messages: randomConflict.driver_portal_messages
        }
      };
      socket.emit("negotiation_mismatch_warning", {
        warning: `SLA BREACH: Requested ${durationMins} min delay exceeds ${ctx.client}'s max ${maxDelay} min threshold by ${excessMins} min. Penalty: \u20B9${penalty.toLocaleString("en-IN")}.`,
        exposed_state,
        requestId
      });
      io.emit("pilot_ai_advisory", {
        resolution: "SLA BREACH DETECTED. AWAITING AI REROUTE.",
        source: "occ-warning"
      });
      socket.emit("ai_resolution_pending", { requestId });
      // Extract the delay accurately
      const delay = mismatchData.requested_delay_mins || 45;

      // Construct the dynamic prompt
      const llmPrompt = `You are a Railway AI. Freight Train F99 is delayed by ${delay} mins.
If delay < 30: Suggest a minor loop-line bypass.
If delay 30-45: Suggest a moderate reroute.
If delay > 45: Suggest an aggressive detour.
Output ONLY the 2-sentence strategy text. No JSON.`;

      // Call Gemini
      try {
        const result = await gemini.models.generateContent({
          model: "gemini-2.5-flash",
          contents: llmPrompt,
          config: { temperature: 0.7 }
        });

        const aiText = result.text;

        // Emit the REAL response back to the client
        socket.emit("ai_resolution_ready", {
          resolutionText: aiText
        });
      } catch (error) {
        console.error("Gemini API Error:", error);
        socket.emit("ai_resolution_ready", { resolutionText: "AI routing failed. Proceed with manual dispatch." });
      }
    } else {
      socket.emit("negotiation_mismatch_warning", {
        warning: null,
        requestId,
        exposed_state: {
          operator_action: {
            trainId,
            requested_delay_mins: durationMins,
            timestamp: getFormattedTime()
          },
          recorded_context: ctx,
          arbitration_result: {
            verdict: "APPROVED",
            max_allowed_delay_mins: maxDelay,
            excess_mins: 0,
            calculated_penalty_inr: 0
          }
        }
      });
    }
  });
  socket.on("disconnect", (reason) => {
    console.log(`Socket disconnected: ${socket.id} (${reason})`);
    const disconnectedPnr = connectedPassengers[socket.id];
    delete connectedPassengers[socket.id];
    Object.keys(pendingCrossCoachSwaps).forEach((swapRequestId) => {
      const pendingSwap = pendingCrossCoachSwaps[swapRequestId];
      if (pendingSwap && (pendingSwap.initiatorPnr === disconnectedPnr || pendingSwap.targetPnr === disconnectedPnr)) {
        delete pendingCrossCoachSwaps[swapRequestId];
      }
    });
    io.emit("seat_update", generateSeatMap());
    socket.removeAllListeners();
  });
});
const PORT = Number(process.env.PORT) || 3001;
server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error("PORT 3001 IN USE - KILL GHOST PROCESS");
    process.exit(1);
  }
  console.error("Server error:", err);
  process.exit(1);
});
server.listen(PORT, () => {
  console.log(`[RAILGUARD CORE] WebSocket Server LIVE on Port ${PORT}`);
});
