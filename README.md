# RailGuard AI

*Autonomous Central Rail Infrastructure Orchestration Layer*

RailGuard AI is a software-first data bus that replaces fragmented legacy rail hardware integrations with one real-time operational control plane. It streams sub-15 ms telemetry to the right decision surface and uses Gemini-powered orchestration to turn emerging safety, service, and commercial conflicts into explainable actions.

## The Core Architecture

RailGuard AI coordinates three real-time pipelines over a shared WebSocket event bus:

| Pipeline | Responsibility | Outcome |
| --- | --- | --- |
| **IoT Edge Bridge** | Polls LoRa/ESP32 fog-signalling hardware for live signal aspect, visibility, and micro-ATP context. | Safety telemetry is propagated to operational dashboards in real time. |
| **B2B SLA Arbitrator** | Uses Gemini AI to intercept manual freight holds, assess SLA exposure, and propose dynamic reroutes for Hackathon Challenge #697. | Dispatchers can prevent multi-lakh financial penalties before a delay becomes a breach. |
| **B2C Economy** | Synchronizes PNR sessions through WebSockets for automated seat-swap regulation and live Ticket Examiner manifest updates. | Passenger and TT actions stay consistent across every connected client. |

```text
LoRa ESP32 / FogSafe receiver ──► IoT Edge Bridge ──┐
                                                     ├──► RailGuard WebSocket data bus ──► React operations surfaces
Gemini SLA arbitration ──────────────────────────────┤
                                                     └──► Passenger / TT PNR synchronization
```

## Installation & Local Setup

### Prerequisites

- Node.js 20 or later
- npm 10 or later
- A Gemini API key for live AI responses (optional; the demo supplies safe fallback responses without one)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure local environment variables

Copy the example file, then add the values available to you:

```bash
cp .env.example .env
```

```env
# Gemini orchestration (optional for fallback-demo mode)
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
GEMINI_MODEL="gemini-3.7-flash"
GEMINI_TIMEOUT_MS="12000"

# IoT Edge Bridge connection
FOGSAFE_URL="https://iot-railway.onrender.com"
RECEIVER_API_KEY="YOUR_FOGSAFE_RECEIVER_API_KEY"
```

> The IoT integration is retained in the repository as a standalone submission component. The core demo can start without hardware credentials; unavailable hardware resolves to its safe fallback state.

### 3. Start RailGuard AI

```bash
npm run dev
```

This starts the core WebSocket/LLM server at `http://localhost:3001` and the Vite frontend at `http://localhost:5173`.

## The Demo Flow

Open the following URLs in separate browser tabs after starting the project:

| URL | What to test |
| --- | --- |
| [`http://localhost:5173/passenger`](http://localhost:5173/passenger) | Sign in with a demo PNR (for example, `1111111111`) and try a B2C seat swap. The portal applies the eligibility and rejection rules in real time. |
| [`http://localhost:5173/tt`](http://localhost:5173/tt) | Observe the live Ticket Examiner manifest. Passenger seat activity is synchronized immediately through the PNR WebSocket channel. |
| [`http://localhost:5173/occ`](http://localhost:5173/occ) | Use the SLA Arbitrator and submit a **45-minute hold**. Gemini evaluates the freight impact and returns a rerouting recommendation for Challenge #697. |
| [`http://localhost:5173/demo`](http://localhost:5173/demo) | Run the Master Auto-Play dashboard for an end-to-end view of the simulated operational workflow. |

---

RailGuard AI is a hackathon demonstration and decision-support prototype. It does not issue real railway movement authority.
