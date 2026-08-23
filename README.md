# RailGuard AI

RailGuard AI is a hackathon demonstration platform for fog-safe railway operations. It synchronizes the Pilot HUD, OCC SLA arbitrator, TTE manifest, passenger portal, and Master Demo through one Socket.IO state bus.

## Live architecture

```text
FogSafe SIG001 HTTP API
        │  poll every second
        ▼
Node + Socket.IO server (port 3001)
        │  global_telemetry / pilot_ai_advisory / seat_update
        ├── Pilot HUD
        ├── OCC Dashboard
        ├── TTE Manifest
        ├── Passenger Portal
        └── Master Demo

Vite + React frontend (port 5173)
```

The backend polls FogSafe signal `SIG001`. `OFFLINE` status is treated as `RED`. The server broadcasts a single authoritative `global_telemetry` payload containing the current aspect and speed; the Pilot HUD and bottom telemetry bar render from that same payload.

## Requirements

- Node.js 20+
- pnpm 11+
- A FogSafe receiver API key
- Optional Gemini API key for live routing responses

## Setup

```bash
pnpm install
cp .env.example .env
```

Configure `.env`:

```env
GEMINI_API_KEY=""
GEMINI_MODEL="gemini-3.7-flash"
GEMINI_TIMEOUT_MS="12000"

FOGSAFE_URL="https://iot-railway.onrender.com"
RECEIVER_API_KEY="your-receiver-api-key"
```

## Run

```bash
pnpm dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:3001
- Demo dashboard: http://localhost:5173/demo

Ports are strict. If either is already occupied, stop the existing RailGuard process before starting the stack again.

## Validation

```bash
pnpm build
pnpm test
```

## Main real-time events

| Event | Producer | Consumers | Purpose |
| --- | --- | --- | --- |
| `global_telemetry` | Hardware poller | Pilot HUD, global footer | Authoritative aspect and speed |
| `pilot_ai_advisory` | Gemini/OCC pipeline | Pilot HUD | Safety and reroute recommendation |
| `seat_update` | PNR/seat service | TTE, Passenger portal | Live berth status |
| `sim_state_update` | Master Demo controller | Master Demo | Timeline scenario update |
| `ai_resolution_ready` | Gemini/OCC pipeline | OCC Dashboard | SLA routing resolution |

## Demo flow

1. Open `/demo` and use the master controls to show simulated conflict resolution.
2. Open `/pilot` to show live FogSafe aspect and speed telemetry.
3. Trigger an OCC SLA breach to show the warning, delayed AI resolution, and Pilot advisory.
4. Open `/tt` to verify the live PNR manifest receives `seat_update` immediately on connection.

## Safety note

RailGuard AI is a presentation prototype. It demonstrates operational decision support only and does not issue real railway movement authority.
