# FogSafe Security Audit & Architecture Assessment

## 1. Executive Summary

This security audit inspects the FogSafe railway signal backend codebase, Git history, authentication architecture, and hardware communication vectors.

Railway signaling is a **safety-critical domain** where unauthorized injection, packet spoofing, replay attacks, or race conditions could directly lead to dangerous operational hazards.

---

## 2. Git History & Secrets Inventory Audit

### Repository Inspection Findings
- **Git Commit History**: `main` branch has no prior commits (`git log` is empty). No previous API keys, tokens, or credentials were committed into Git history.
- **Git-Ignored Files**:
  - `.env` is explicitly ignored in [`.gitignore`](file:///Users/apple/Desktop/Iot_Railway/.gitignore).
  - SQLite database binaries (`*.db`, `*.sqlite`) and journals are ignored in [`.gitignore`](file:///Users/apple/Desktop/Iot_Railway/.gitignore).
- **Remediated Items**:
  - `fogsafe-secret-key-change-in-production` in `.env.example` was identified and removed. Replaced with empty placeholder and explicit generation instructions via `openssl rand -hex 32`.
  - Hardcoded or fallback secret values have been completely purged from source code.

---

## 3. Threat Model & Vulnerability Remediation

| Threat Vector | Severity | Previous State | Remediated Architecture |
|---|---|---|---|
| **Timing Side-Channel on API Keys** | Medium | Direct string equality check (`submitted === actual`) | **Constant-Time Hash Comparison**: Uses `crypto.timingSafeEqual` on SHA-256 digests in [`src/middleware/auth.ts`](file:///Users/apple/Desktop/Iot_Railway/src/middleware/auth.ts) to prevent byte-by-byte timing inference. |
| **Unauthenticated Ingestion in Production** | Critical | Allowed open ingestion if `INGEST_API_KEY` was left empty | **Strict Production Enforcement**: If `NODE_ENV=production`, the application refuses to start unless `TRANSMITTER_API_KEY` is explicitly configured. |
| **Transmitter vs Receiver Credential Shared Risk** | High | Single key shared across all functions | **Role-Separated Authentication**: `TRANSMITTER_API_KEY` (write/ingest) and `RECEIVER_API_KEY` (read/query) are isolated. Compromise of a cab receiver cannot forge signal updates. |
| **Partial State Mutation / Non-Atomic DB Updates** | High | Individual repository calls without transaction wrapping | **ACID Database Transactions**: Ingestion mutations are executed inside `DatabaseManager.transaction(() => { ... })` with automatic rollback on error. |
| **Denial-of-Service via Microcontroller Reboot Lockout** | Medium | Out-of-order sequence check permanently locked signals after ESP32 rebooted from packet 1 | **Reboot Recovery Machine**: Detects sequence resets (`packetId === 1` or gap $\ge$ threshold) and re-synchronizes baseline safely without allowing stale jitter packets. |
| **Replay & Duplicate Attack** | Medium | Re-transmitted packet could alter state or timestamps unexpectedly | **Idempotent Duplicate Suppression**: Matching `packetId` records a duplicate audit event without modifying aspect or triggering alarms. |
| **Denial-of-Service / Traffic Flooding** | Medium | Unchecked request frequency | **IP-based Rate Limiter**: Express-rate-limit configured with configurable window and request threshold. |
| **HTTP Injection & Malformed Frames** | High | Route handler parsing raw string | **Strict 7-Token PacketValidator & Zod Schemas**: Rejects unexpected delimiters, unsupported versions, negative counters, and unapproved aspects before business logic. |

---

## 4. Authentication Architecture: Single Key vs Role-Separated Keys

### Analysis of Approaches
1. **Single Shared API Key**:
   - *Pros*: Simple configuration.
   - *Cons*: High security risk. The receiver ESP32 (installed inside trains or passenger stations) contains the same key as the trackside transmitter. An attacker extracting the receiver firmware can forge trackside red/green signals.
2. **Role-Separated Keys (Chosen Architecture)**:
   - `TRANSMITTER_API_KEY`: Only for `POST /api/v1/ingest/packet`.
   - `RECEIVER_API_KEY`: Only for `GET /api/v1/signals/...`.
   - *Why*: Adheres to the **Principle of Least Privilege**. Station monitors and cab receivers only need read permission.
3. **Key Rotation Mechanism**:
   - In live railway deployments, firmware keys must be rotatable without system downtime.
   - The backend supports comma-separated keys (`TRANSMITTER_API_KEY=new_key,old_key`). Firmware updates can be deployed in phases while both keys remain temporarily valid.

---

## 5. Security Best Practices for ESP32 Deployment

1. **Enforce HTTPS (TLS 1.2 / 1.3)**:
   - ESP32 must use `WiFiClientSecure` with the backend's root CA certificate to prevent Man-in-the-Middle (MitM) packet inspection or modification.
2. **Flash NVS Encryption on ESP32**:
   - Enable ESP32 hardware Flash Encryption to prevent physical extraction of API keys from the microcontroller's flash memory.
3. **Zero Secret Logging**:
   - Never print raw API keys in Serial monitor logs (`Serial.println(apiKey)` must be omitted from production firmware).
