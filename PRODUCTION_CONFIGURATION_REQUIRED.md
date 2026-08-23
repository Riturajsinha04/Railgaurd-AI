# FogSafe Backend — Production Configuration & Secrets Specification

> [!IMPORTANT]
> **CRITICAL SECURITY DIRECTIVE**:
> No production secrets, passwords, or API keys are pre-generated in this repository.
> You must generate your own cryptographically secure keys following the exact commands below and store them securely in your production environment variables.
> **NEVER commit populated `.env` files or credentials into Git.**

---

## Complete Production Environment Variables Matrix

Below is the definitive catalog of every configuration variable utilized by the FogSafe backend runtime.

---

### 1. `TRANSMITTER_API_KEY`

- **1. VARIABLE NAME**: `TRANSMITTER_API_KEY` (Alias: `INGEST_API_KEY`)
- **2. PURPOSE**: Authenticates trackside ESP32 transmitters and gateway devices when posting signal packets to `POST /api/v1/ingest/packet`. Prevents unauthorized actors from injecting forged railway signal states or denial-of-service packet storms.
- **3. WHERE IT IS USED**: [`src/config/index.ts`](file:///Users/apple/Desktop/Iot_Railway/src/config/index.ts) and [`src/middleware/auth.ts`](file:///Users/apple/Desktop/Iot_Railway/src/middleware/auth.ts) (`requireTransmitterAuth` middleware).
- **4. WHETHER IT IS REQUIRED**: **YES (MANDATORY in `NODE_ENV=production`)**. The backend server will intentionally halt startup if this variable is missing in production mode.
- **5. WHETHER IT IS SECRET**: **YES (High Severity Secret)**.
- **6. EXACTLY HOW I SHOULD GENERATE/OBTAIN IT**:
  Generate a 256-bit cryptographically secure hexadecimal string using OpenSSL or Node.js crypto:
  ```bash
  # Using OpenSSL (Recommended):
  openssl rand -hex 32

  # Alternatively, using Node.js:
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

  # Alternatively, using Python 3:
  python3 -c "import secrets; print(secrets.token_hex(32))"
  ```
  *(Expected format: 64-character hexadecimal string, e.g., `4f9e8a7b...`)*
- **7. WHERE IT SHOULD BE STORED**:
  - **Backend Server**: Production environment variable (`TRANSMITTER_API_KEY` in cloud dashboard: Render, Railway, Fly.io, AWS ECS, or production `.env` file with `chmod 600`).
  - **Transmitter ESP32 Firmware**: Defined in the C++ firmware secret header (`config.h` or Flash NVS) transmitted in the `X-API-Key` HTTP header.
- **8. WHICH COMPONENT USES IT**: Trackside ESP32 Transmitter firmware, LoRa-to-Wi-Fi gateway firmware, Ingestion Controller.
- **9. WHETHER IT MUST BE ROTATED**: **YES** (Recommended every 90–180 days or immediately upon suspected firmware compromise). The backend natively supports zero-downtime key rotation by accepting a comma-separated list of active keys (e.g. `PRIMARY_KEY,OLD_KEY`).
- **10. WHETHER IT SHOULD EVER BE COMMITTED TO GIT**: **NEVER**.

---

### 2. `RECEIVER_API_KEY`

- **1. VARIABLE NAME**: `RECEIVER_API_KEY`
- **2. PURPOSE**: Restricts read access to railway monitoring endpoints (`GET /api/v1/signals`, `GET /api/v1/signals/:signalId/status`, `GET /api/v1/receivers`) to authorized cab receiver ESP32 devices and authenticated operator dashboards.
- **3. WHERE IT IS USED**: [`src/config/index.ts`](file:///Users/apple/Desktop/Iot_Railway/src/config/index.ts) and [`src/middleware/auth.ts`](file:///Users/apple/Desktop/Iot_Railway/src/middleware/auth.ts) (`requireReceiverAuth` middleware).
- **4. WHETHER IT IS REQUIRED**: **OPTIONAL** (If left empty, read endpoints are open for public monitoring dashboards; if configured, all queries must supply the key).
- **5. WHETHER IT IS SECRET**: **YES (Medium Severity Secret)**.
- **6. EXACTLY HOW I SHOULD GENERATE/OBTAIN IT**:
  ```bash
  # Using OpenSSL:
  openssl rand -hex 32
  ```
- **7. WHERE IT SHOULD BE STORED**:
  - **Backend Server**: Production environment variable `RECEIVER_API_KEY`.
  - **Receiver ESP32 Firmware**: In the receiver C++ firmware (`config.h` or Flash NVS) transmitted in the `X-API-Key` HTTP header.
- **8. WHICH COMPONENT USES IT**: Cab Receiver ESP32, Station Receiver units, Signal Controller.
- **9. WHETHER IT MUST BE ROTATED**: **YES** (Supports comma-separated rotation list).
- **10. WHETHER IT SHOULD EVER BE COMMITTED TO GIT**: **NEVER**.

---

### 3. `DATABASE_PATH`

- **1. VARIABLE NAME**: `DATABASE_PATH`
- **2. PURPOSE**: Specifies the filesystem location of the persistent SQLite database file storing signal records, receiver records, and the immutable event audit trail.
- **3. WHERE IT IS USED**: [`src/db/database.ts`](file:///Users/apple/Desktop/Iot_Railway/src/db/database.ts).
- **4. WHETHER IT IS REQUIRED**: **YES** (Defaults to `./data/fogsafe.db` if not specified).
- **5. WHETHER IT IS SECRET**: **NO** (Filesystem path, not a secret).
- **6. EXACTLY HOW I SHOULD GENERATE/OBTAIN IT**:
  **USER CONFIGURATION REQUIRED**: Provide the target absolute or relative path where the persistent volume is mounted on your server/container.
  - Local default: `./data/fogsafe.db`
  - Docker container default: `/app/data/fogsafe.db` (mapped to persistent volume `fogsafe_data`)
- **7. WHERE IT SHOULD BE STORED**: `.env` / Container environment variables.
- **8. WHICH COMPONENT USES IT**: Database Manager (`node:sqlite`).
- **9. WHETHER IT MUST BE ROTATED**: **NO**.
- **10. WHETHER IT SHOULD EVER BE COMMITTED TO GIT**: **YES (Path definition in `.env.example` is safe; the actual database binary `*.db` must NOT be committed)**.

---

### 4. `PORT`

- **1. VARIABLE NAME**: `PORT`
- **2. PURPOSE**: Port on which the Express HTTP server listens for incoming connections.
- **3. WHERE IT IS USED**: [`src/server.ts`](file:///Users/apple/Desktop/Iot_Railway/src/server.ts) and [`src/config/index.ts`](file:///Users/apple/Desktop/Iot_Railway/src/config/index.ts).
- **4. WHETHER IT IS REQUIRED**: **NO** (Render and other PaaS providers inject `$PORT`; local development may use `3000`).
- **5. WHETHER IT IS SECRET**: **NO**.
- **6. EXACTLY HOW I SHOULD GENERATE/OBTAIN IT**: Do not set it manually on Render; use the platform-provided `$PORT`. Set a local development value such as `3000` only when running outside the PaaS.
- **7. WHERE IT SHOULD BE STORED**: `.env` or PaaS environment settings.
- **8. WHICH COMPONENT USES IT**: Express Server.
- **9. WHETHER IT MUST BE ROTATED**: **NO**.
- **10. WHETHER IT SHOULD EVER BE COMMITTED TO GIT**: **YES**.

---

### 5. `NODE_ENV`

- **1. VARIABLE NAME**: `NODE_ENV`
- **2. PURPOSE**: Sets the runtime environment mode (`production`, `development`, or `test`). In `production`, enforces strict API key verification and optimized performance.
- **3. WHERE IT IS USED**: [`src/config/index.ts`](file:///Users/apple/Desktop/Iot_Railway/src/config/index.ts), [`src/utils/logger.ts`](file:///Users/apple/Desktop/Iot_Railway/src/utils/logger.ts).
- **4. WHETHER IT IS REQUIRED**: **YES** (Must be set to `production` in live deployments).
- **5. WHETHER IT IS SECRET**: **NO**.
- **6. EXACTLY HOW I SHOULD GENERATE/OBTAIN IT**: Set explicitly to `production`.
- **7. WHERE IT SHOULD BE STORED**: `.env` or PaaS settings.
- **8. WHICH COMPONENT USES IT**: Entire application runtime.
- **9. WHETHER IT MUST BE ROTATED**: **NO**.
- **10. WHETHER IT SHOULD EVER BE COMMITTED TO GIT**: **YES**.

---

### 6. `HOST`

- **1. VARIABLE NAME**: `HOST`
- **2. PURPOSE**: Network interface binding address.
- **3. WHERE IT IS USED**: [`src/server.ts`](file:///Users/apple/Desktop/Iot_Railway/src/server.ts).
- **4. WHETHER IT IS REQUIRED**: **NO** (Defaults to `0.0.0.0` which binds to all IPv4 interfaces).
- **5. WHETHER IT IS SECRET**: **NO**.
- **6. EXACTLY HOW I SHOULD GENERATE/OBTAIN IT**: Set to `0.0.0.0`.
- **7. WHERE IT SHOULD BE STORED**: `.env`.
- **8. WHICH COMPONENT USES IT**: Node.js HTTP listener.
- **9. WHETHER IT MUST BE ROTATED**: **NO**.
- **10. WHETHER IT SHOULD EVER BE COMMITTED TO GIT**: **YES**.

---

### 7. `CORS_ORIGIN`

- **1. VARIABLE NAME**: `CORS_ORIGIN`
- **2. PURPOSE**: Restricts browser Cross-Origin Resource Sharing to authorized frontend dashboard domains.
- **3. WHERE IT IS USED**: [`src/app.ts`](file:///Users/apple/Desktop/Iot_Railway/src/app.ts).
- **4. WHETHER IT IS REQUIRED**: **NO** (Defaults to `*` for open development/hackathon API access).
- **5. WHETHER IT IS SECRET**: **NO**.
- **6. EXACTLY HOW I SHOULD GENERATE/OBTAIN IT**:
  **USER CONFIGURATION REQUIRED**: In production, specify your web dashboard URL, e.g., `https://fogsafe.railway.org,https://dashboard.railway.org` or leave as `*` for public REST access.
- **7. WHERE IT SHOULD BE STORED**: `.env` or PaaS settings.
- **8. WHICH COMPONENT USES IT**: Express CORS middleware.
- **9. WHETHER IT MUST BE ROTATED**: **NO**.
- **10. WHETHER IT SHOULD EVER BE COMMITTED TO GIT**: **YES**.

---

### 8. `RATE_LIMIT_WINDOW_MS` & `RATE_LIMIT_MAX_REQUESTS`

- **1. VARIABLE NAME**: `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX_REQUESTS`
- **2. PURPOSE**: Protects API against denial-of-service and flooding attacks by throttling requests per IP address.
- **3. WHERE IT IS USED**: [`src/middleware/rateLimiter.ts`](file:///Users/apple/Desktop/Iot_Railway/src/middleware/rateLimiter.ts).
- **4. WHETHER IT IS REQUIRED**: **NO** (Defaults: `RATE_LIMIT_WINDOW_MS=60000`, `RATE_LIMIT_MAX_REQUESTS=1000`).
- **5. WHETHER IT IS SECRET**: **NO**.
- **6. EXACTLY HOW I SHOULD GENERATE/OBTAIN IT**: Set numerical values based on expected device frequency (e.g. 1000 requests / 60 seconds).
- **7. WHERE IT SHOULD BE STORED**: `.env`.
- **8. WHICH COMPONENT USES IT**: Express Rate Limiting middleware.
- **9. WHETHER IT MUST BE ROTATED**: **NO**.
- **10. WHETHER IT SHOULD EVER BE COMMITTED TO GIT**: **YES**.

---

### 9. `SIGNAL_TIMEOUT_SECONDS` & `RECEIVER_TIMEOUT_SECONDS`

- **1. VARIABLE NAME**: `SIGNAL_TIMEOUT_SECONDS` / `RECEIVER_TIMEOUT_SECONDS`
- **2. PURPOSE**: Defines liveness threshold intervals. If no heartbeat is received within `SIGNAL_TIMEOUT_SECONDS`, signal status degrades to `DEGRADED`; at `2x` interval, it marks `OFFLINE`.
- **3. WHERE IT IS USED**: [`src/services/signalService.ts`](file:///Users/apple/Desktop/Iot_Railway/src/services/signalService.ts) and [`src/services/receiverService.ts`](file:///Users/apple/Desktop/Iot_Railway/src/services/receiverService.ts).
- **4. WHETHER IT IS REQUIRED**: **NO** (Defaults: `SIGNAL_TIMEOUT_SECONDS=60`, `RECEIVER_TIMEOUT_SECONDS=120`).
- **5. WHETHER IT IS SECRET**: **NO**.
- **6. EXACTLY HOW I SHOULD GENERATE/OBTAIN IT**: Configure based on hardware heartbeat transmission interval (typically 5–15 seconds on ESP32 transmitter).
- **7. WHERE IT SHOULD BE STORED**: `.env`.
- **8. WHICH COMPONENT USES IT**: Signal & Receiver Services.
- **9. WHETHER IT MUST BE ROTATED**: **NO**.
- **10. WHETHER IT SHOULD EVER BE COMMITTED TO GIT**: **YES**.

---

### 10. `SEQUENCE_RESET_THRESHOLD`

- **1. VARIABLE NAME**: `SEQUENCE_RESET_THRESHOLD`
- **2. PURPOSE**: Defines the packet counter gap threshold for automatic sequence recovery when an ESP32 microcontroller restarts/reboots.
- **3. WHERE IT IS USED**: [`src/services/signalService.ts`](file:///Users/apple/Desktop/Iot_Railway/src/services/signalService.ts).
- **4. WHETHER IT IS REQUIRED**: **NO** (Defaults to `20`).
- **5. WHETHER IT IS SECRET**: **NO**.
- **6. EXACTLY HOW I SHOULD GENERATE/OBTAIN IT**: Numerical integer (default: 20).
- **7. WHERE IT SHOULD BE STORED**: `.env`.
- **8. WHICH COMPONENT USES IT**: Signal Service state machine.
- **9. WHETHER IT MUST BE ROTATED**: **NO**.
- **10. WHETHER IT SHOULD EVER BE COMMITTED TO GIT**: **YES**.

---

## Summary Checklist for Deployment

| Variable | Required in Prod? | Is Secret? | Method to Generate |
|---|---|---|---|
| `TRANSMITTER_API_KEY` | **YES** | **YES** | `openssl rand -hex 32` |
| `RECEIVER_API_KEY` | Optional | **YES** | `openssl rand -hex 32` |
| `DATABASE_PATH` | **YES** | NO | Specify path to persistent disk volume |
| `PORT` | Auto / Yes | NO | PaaS-provided `$PORT` (local default `3000`) |
| `NODE_ENV` | **YES** | NO | Set `production` |
| `HOST` | **YES** | NO | Set `0.0.0.0` |
| `CORS_ORIGIN` | Optional | NO | Set dashboard domain or `*` |
| `RATE_LIMIT_MAX_REQUESTS` | Optional | NO | Set integer (e.g. `1000`) |
| `SIGNAL_TIMEOUT_SECONDS` | Optional | NO | Set integer (e.g. `60`) |
