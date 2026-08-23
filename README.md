# RailGuard AI — 100 km Triage Engine

Backend MVP for the AI & Algorithms Lead: deterministic shared-track conflict detection with real-time Socket.IO updates and optional Gemini operator triage.

## Run

```bash
npm install
cp .env.example .env
npm run dev
```

Endpoints: `GET /api/sector`, `GET /api/conflicts`, `GET /api/dispatch-comparison`, `POST /api/triage`, and `POST /api/trains/:id/delay` with `{ "delayMinutes": 12 }`.

`GET /api/dispatch-comparison` gives the frontend a deterministic Legacy Manual vs AI-Optimized scenario: `57` cumulative legacy delay minutes, `41` minutes saved, and a `72%` efficiency gain. It is a transparent hackathon simulation, not movement authority.

`POST /api/triage` is deliberately non-authoritative. It sends the fixed JSON state and deterministic conflict results to Gemini with a JSON schema, and falls back to deterministic advice if an API key is not configured or Gemini is unavailable. Connected dashboards receive `sector:update` after a delay change.


# FogSafe Railway Signal Communication Backend 🚂📡

Production-grade, high-reliability backend service for the **FogSafe Railway Signal Safety System**. Designed for poor-visibility and dense fog conditions, FogSafe ingests, verifies, tracks, and audits trackside signal states transmitted from ESP32 LoRa transmitters to receiver gateways.

---

## 🌟 Key Features

- **Exact CRC-16-CCITT Hardware Checksum Validation**:
  - Polynomial: `0x1021`, Initial: `0xFFFF`, MSB-first.
  - Byte-for-byte fidelity with ESP32 transmitter firmware.
- **Dedicated Layered Architecture**:
  - Decoupled routes, controllers, services, repositories, and validation layers.
- **Robust State & Sequence Machine**:
  - Detects duplicate and out-of-order packets via packet ID tracking.
  - Distinguishes between `ASPECT_UPDATE` and `HEARTBEAT` messages.
  - Preserves established aspects during heartbeat liveness updates.
- **Dynamic Signal & Receiver Health Evaluation**:
  - Automatically assesses `ONLINE`, `DEGRADED`, and `OFFLINE` statuses based on configurable timeouts.
- **Zero-Dependency Persistent Database**:
  - High-performance embedded SQLite database using built-in `node:sqlite` (or container volume mapping).
  - Automated database migrations and structured indexes.
- **Complete REST API v1**:
  - Endpoints for packet ingestion, signal queries, event audit logs, receiver tracking, and health metrics.
- **Enterprise Security & Observability**:
  - Helmet security headers, configurable CORS, IP rate limiting, input sanitization via Zod, and structured Pino JSON logging.
- **Hardware-Agnostic Simulator CLI**:
  - Interactive test runner and continuous traffic generator for hackathon demos.

---

## 🏗️ Architecture

```
[Signal ESP32 (Transmitter)]
       |
       | LoRa (SX1278 physical / simulated placeholder in Wokwi)
       v
[Receiver ESP32 (Gateway)]
       |
       | Wi-Fi / HTTPS (JSON Ingestion)
       v
[FogSafe Backend]
  ├── Ingestion & Rate Limiting (`POST /api/v1/ingest/packet`)
  ├── Packet Validator (7-part delimiter, types, CRC-16-CCITT recalculation)
  ├── Sequence & State Engine (New vs Duplicate vs Stale packet detection)
  ├── Persistence Layer (Signals, Receivers, Signal Events Audit Log)
  └── REST API v1 (Monitoring APIs, System Health Diagnostics)
```

---

## 📦 Project Structure

```
.
├── src/
│   ├── config/             # Environment variables and configuration schema (Zod)
│   ├── controllers/        # HTTP route controllers (Ingest, Signals, Receivers, Health)
│   ├── db/                 # SQLite manager, schema migrations, and connection handling
│   ├── middleware/         # Auth, Rate Limiter, Error Handler, Request Validation
│   ├── repositories/       # Data Access Layer (SignalRepo, ReceiverRepo, EventRepo)
│   ├── routes/             # Versioned REST API routing (/api/v1/...)
│   ├── services/           # Business logic, packet parser, and state machine
│   ├── types/              # TypeScript domain types and interfaces
│   ├── utils/              # CRC-16 calculator, Pino logger
│   ├── app.ts              # Express application factory and middleware pipeline
│   └── server.ts           # Server bootstrap and graceful shutdown lifecycle
├── tests/                  # Unit and integration test suites (Vitest + Supertest)
├── scripts/                # Packet simulator and CLI test runner
├── docs/                   # API reference and Hardware integration guide
├── Dockerfile              # Multi-stage production container build
├── docker-compose.yml      # Local container orchestration
└── package.json
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js `v20+` or `v22+`
- npm `v10+`

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
```

### 3. Build & Run in Development
```bash
# Start in hot-reload development mode
npm run dev

# Or build and start production server
npm run build
npm start
```
The server will start on `http://127.0.0.1:3000`.

---

## 🧪 Automated Testing

FogSafe includes comprehensive automated tests covering all 14 required validation and state transition scenarios:

```bash
npm test
```

### Test Coverage Highlights:
- ✅ Hardware CRC-16-CCITT calculation against test vectors.
- ✅ Packet field count, delimiter, version, aspect, packet ID, and message type validation.
- ✅ Corrupted CRC and malformed packet rejection.
- ✅ New signal registration and state progression.
- ✅ Duplicate packet detection and idempotent handling.
- ✅ Out-of-order packet protection.
- ✅ Heartbeat liveness updates preserving current aspect.
- ✅ Supertest integration tests for all `/api/v1` REST endpoints.

---

## 📡 Packet Simulator & Demo Runner

Test the backend end-to-end without physical hardware:

```bash
# Run full automated demo scenarios (Progression, Rejections, Duplicates, Status)
npm run simulate

# Run continuous multi-signal simulator (SIG001, SIG002, SIG003)
npm run simulate -- --continuous

# Send a single custom raw packet
npm run simulate -- --send "1|SIG001|GREEN|8|HEARTBEAT|0|2446"
```

---

## 📖 REST API Overview

Base URL: `http://localhost:3000/api/v1`

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/v1/ingest/packet` | Ingest raw signal packet from receiver/gateway |
| `GET` | `/api/v1/signals` | List all tracked signals and their current aspect |
| `GET` | `/api/v1/signals/:signalId` | Get detailed state for a specific signal |
| `GET` | `/api/v1/signals/:signalId/events` | Query event history & audit trail for a signal |
| `GET` | `/api/v1/signals/:signalId/status` | Get lightweight signal status summary |
| `GET` | `/api/v1/receivers` | List all registered receiver gateways |
| `GET` | `/api/v1/receivers/:receiverId` | Get detailed receiver metadata |
| `GET` | `/api/v1/receivers/:receiverId/status` | Get receiver health and message counts |
| `GET` | `/api/v1/health` | Backend and database health check |

*See [docs/api_reference.md](file:///Users/apple/Desktop/Iot_Railway/docs/api_reference.md) for full request/response schemas and examples.*

---

## 💻 Example Curl Requests

### 1. Ingest Heartbeat Packet
```bash
curl -X POST http://127.0.0.1:3000/api/v1/ingest/packet \
  -H "Content-Type: application/json" \
  -H "X-Receiver-Id: RX001" \
  -d '{"packet": "1|SIG001|GREEN|8|HEARTBEAT|0|2446"}'
```

### 2. Ingest Aspect Update (Signal changes to RED)
```bash
curl -X POST http://127.0.0.1:3000/api/v1/ingest/packet \
  -H "Content-Type: application/json" \
  -H "X-Receiver-Id: RX001" \
  -d '{"packet": "1|SIG001|RED|9|ASPECT_UPDATE|0|70BD"}'
```

### 3. Query Signal State
```bash
curl http://127.0.0.1:3000/api/v1/signals/SIG001
```

### 4. Query Signal Event History
```bash
curl "http://127.0.0.1:3000/api/v1/signals/SIG001/events?limit=10"
```

### 5. Check System Health
```bash
curl http://127.0.0.1:3000/api/v1/health
```

---

## 🐳 Docker Deployment

### Run with Docker Compose
```bash
docker compose up -d --build
```

### Build and Run Standalone Container
```bash
docker build -t fogsafe-backend .
docker run -d -p 3000:3000 -v fogsafe_data:/app/data --name fogsafe fogsafe-backend
```

### Cloud Deployments
- **Render / Railway / Fly.io**: Connect the git repository and set the required environment variables (`NODE_ENV=production`, `HOST=0.0.0.0`). Let the platform provide `PORT`; local `3000` examples do not apply to the deployed service.

---

## 📄 License
MIT License. Created for the FogSafe Railway Safety Project.
