# FogSafe Configuration Discrepancies & Code Verification Matrix

This document cross-references every configuration item across existing documentation, the `.env` file, and the actual executable TypeScript codebase.

---

## 1. Discrepancy Matrix

| Item | Existing Documentation Says | Code Actually Does | Correct Final Configuration |
|---|---|---|---|
| **Transmitter Ingestion Secret Name** | `docs/api_reference.md` mentioned `INGEST_API_KEY`. Newer `PRODUCTION_CONFIGURATION_REQUIRED.md` and `DEPLOYMENT.md` mention `TRANSMITTER_API_KEY`. | [`src/config/index.ts`](file:///Users/apple/Desktop/Iot_Railway/src/config/index.ts) line 38 resolves: `TRANSMITTER_API_KEY \|\| INGEST_API_KEY \|\| ''`. Both are valid in code, but `TRANSMITTER_API_KEY` is the primary canonical name. | Use `TRANSMITTER_API_KEY` as canonical primary name; `INGEST_API_KEY` is maintained as a fallback alias. |
| **Receiver Query Secret Name** | Mentioned as `RECEIVER_API_KEY` in `PRODUCTION_CONFIGURATION_REQUIRED.md` and `API_CONTRACT.md`. Missing from older `.env`. | [`src/config/index.ts`](file:///Users/apple/Desktop/Iot_Railway/src/config/index.ts) line 18 reads `RECEIVER_API_KEY`. [`src/middleware/auth.ts`](file:///Users/apple/Desktop/Iot_Railway/src/middleware/auth.ts) enforces it on `GET /api/v1/signals` and `GET /api/v1/receivers` if non-empty. | `RECEIVER_API_KEY` is an **OPTIONAL** secret. If left empty, read endpoints are public. If set, receivers must provide `X-API-Key`. |
| **Local `.env` formatting** | Local `.env` had empty `INGEST_API_KEY=` and an unassigned raw hash `cc037edb...` on line 12. | Unassigned raw hash on a line by itself in `.env` is ignored by `dotenv` as an invalid entry. | Format correctly as `TRANSMITTER_API_KEY=cc037edb97ee8772522b4a850f45364d63077f10e67e4e435ccdffee2dff782f` or leave empty in dev mode. |
| **Database Technology** | Some deployment guides mention PostgreSQL for enterprise scaling. | [`src/db/database.ts`](file:///Users/apple/Desktop/Iot_Railway/src/db/database.ts) uses Node.js built-in `node:sqlite` (`DatabaseSync`) targeting `DATABASE_PATH`. | Current executable code uses **SQLite**. No PostgreSQL or external DB service is needed. |
| **Sequence Reset Threshold** | Described in `PRODUCTION_CONFIGURATION_REQUIRED.md`. Missing in older `.env`. | [`src/config/index.ts`](file:///Users/apple/Desktop/Iot_Railway/src/config/index.ts) line 21 reads `SEQUENCE_RESET_THRESHOLD` with default value `20`. | Include `SEQUENCE_RESET_THRESHOLD=20` in `.env.example` as an optional parameter. |
| **Ingestion Auth Header** | Documented as `X-API-Key` or `Authorization: Bearer <key>`. | [`src/middleware/auth.ts`](file:///Users/apple/Desktop/Iot_Railway/src/middleware/auth.ts) lines 20–32 checks both `X-API-Key` and `Authorization: Bearer`. | Both headers are fully supported by code. Recommended standard for ESP32: `X-API-Key`. |
