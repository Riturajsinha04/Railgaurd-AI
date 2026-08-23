# RailGuard AI 🚂🧠

## Autonomous Central Rail Infrastructure & Orchestration Layer

![Hackathon Submission](https://img.shields.io/badge/Hackathon-Submission-ff4b4b?style=for-the-badge)
![React](https://img.shields.io/badge/React-18-61dafb?style=for-the-badge&logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io-Real--Time-010101?style=for-the-badge&logo=socket.io&logoColor=white)
![Google Gemini AI](https://img.shields.io/badge/Google_Gemini-AI-4285F4?style=for-the-badge&logo=google&logoColor=white)
![IoT Hardware](https://img.shields.io/badge/IoT-ESP32_%2B_LoRa-00bfa5?style=for-the-badge)

RailGuard AI transitions railway infrastructure from expensive, fragmented legacy hardware—such as ₹50 Lakh/km Kavach deployments—to a scalable, software-first real-time data bus. Agentic AI turns live infrastructure telemetry and human operations into coordinated, explainable decisions across freight, passenger, and locomotive workflows.

## The Real-World Problem & Our Solution

### The broken state of rail operations

Rail operations are often governed by disconnected systems and manual intervention:

- **B2B freight:** Manual OCC dispatch mistakes can breach contractual freight SLAs and create multi-lakh rupee penalties.
- **B2C passenger operations:** TTEs rely on paper manifests and ad-hoc judgement, creating friction, inequity, and risk during seat swaps.
- **Safety in dense fog:** Low visibility can blind locomotive pilots to physical signal aspects when fast, trustworthy signal awareness matters most.

### The RailGuard AI solution

RailGuard AI is a unified, sub-15 ms WebSocket state engine that ingests physical hardware telemetry and human inputs into one operational picture. Gemini LLM arbitration then assists the right role—OCC dispatcher, TTE, passenger, or loco-pilot—with contextual, real-time action recommendations.

## The Three Core Architectures (The Cycles)

### Cycle 1 — B2B Freight SLA Arbitrator

**Hackathon Challenge #697**

The [`/occ`](http://localhost:5173/occ) dashboard intercepts manual dispatch commands before they become expensive operational errors. When an operator attempts to delay a freight train beyond its contractual SLA, RailGuard AI blocks the action, calculates the financial penalty in real time, and invokes Gemini to generate a dynamic loop-line rerouting strategy that protects the SLA.

### Cycle 2 — B2C Passenger Economy & Regulatory Firewall

The [`/passenger`](http://localhost:5173/passenger) and [`/tt`](http://localhost:5173/tt) dashboards synchronize instantly through the shared state engine. Digital seat-swap arbitration cross-references PNR demographics—such as age and gender—to automatically block invalid or unsafe swaps, including a 25-year-old male attempting to take a Senior Citizen berth.

### Cycle 3 — IoT Edge Fog Mitigation (Micro-ATP)

Trackside ESP32/LoRa nodes publish live lamp aspects through HTTP polling into RailGuard AI. When a physical **RED** signal is detected in dense fog, the pilot UI automatically bleeds locomotive speed to **0 km/h** and sends an AI-generated reroute telex to the Loco-Pilot HUD.

## Technical Stack

| Layer | Technologies | Responsibility |
| --- | --- | --- |
| Frontend | React, Vite, Tailwind CSS | Real-time OCC, passenger, TTE, and pilot operational dashboards |
| Backend | Node.js, Express, Socket.io | WebSocket state engine, APIs, and orchestration workflows |
| AI | Google Gemini 2.5 Flash | Contextual SLA rerouting and operational decision support |
| Hardware | ESP32, LoRa, HTTP API polling | Edge signal telemetry and fog-mitigation events |

## Local Installation & Startup Guide

### 1. Clone the repository

```bash
git clone https://github.com/Riturajsinha04/Railgaurd-AI.git
cd Railgaurd-AI
```

### 2. Create a `.env` file

Create a `.env` file in the project root with the following values:

```env
GEMINI_API_KEY=your_key_here
FOGSAFE_URL=https://iot-railway.onrender.com
RECEIVER_API_KEY=38f3943247bdd7e617cb12ca745cf0464b6b777170243b8088b89e519e9d9c79
PORT=3001
```

### 3. Install dependencies

```bash
npm install
```

The project uses `concurrently` to run the frontend and backend development processes together.

### 4. Start RailGuard AI

```bash
npm run dev
```

This starts the Vite client on **port 5173** and the Socket.io/WebSocket server on **port 3001**.

## The Demo Walkthrough (Where to Look)

- [http://localhost:5173/](http://localhost:5173/) — **Master Dashboard**
- [http://localhost:5173/occ](http://localhost:5173/occ) — **Test the SLA Breach AI Arbitrator here.**
- [http://localhost:5173/pilot](http://localhost:5173/pilot) — **Loco-Pilot HUD (hardware syncs here).**
- [http://localhost:5173/tt](http://localhost:5173/tt) and [http://localhost:5173/passenger](http://localhost:5173/passenger) — **Test the B2C Seat Swap firewall here.**
