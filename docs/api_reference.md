# FogSafe Railway Signal Backend - API Reference (v1)

Base URL: `http://<host>:<port>/api/v1`

---

## 1. Ingestion Endpoint

### Submit Railway Packet
- **Endpoint**: `POST /api/v1/ingest/packet`
- **Headers**:
  - `Content-Type: application/json`
  - `X-Receiver-Id: RX001` *(optional, default: `RX_DEFAULT`)*
  - `X-API-Key: <secret>` *(optional in development, required in production via `TRANSMITTER_API_KEY` or `INGEST_API_KEY`)*

#### Request Body
```json
{
  "packet": "1|SIG001|GREEN|8|HEARTBEAT|0|2446"
}
```
*Note: `"rawPacket"` is also accepted as an alias for `"packet"`.*

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "status": "ACCEPTED",
    "message": "Signal SIG001 registered with aspect GREEN",
    "signalId": "SIG001",
    "receiverId": "RX001",
    "packetId": 8,
    "aspect": "GREEN",
    "messageType": "HEARTBEAT",
    "signalState": {
      "signalId": "SIG001",
      "currentAspect": "GREEN",
      "lastPacketId": 8,
      "lastSeen": "2026-08-22T13:12:02.351Z",
      "status": "ONLINE",
      "lastAspectChange": "2026-08-22T13:12:02.351Z",
      "createdAt": "2026-08-22T13:12:02.351Z",
      "updatedAt": "2026-08-22T13:12:02.351Z"
    },
    "receiverState": {
      "receiverId": "RX001",
      "name": "Receiver RX001",
      "lastSeen": "2026-08-22T13:12:02.351Z",
      "status": "ONLINE",
      "ipAddress": "127.0.0.1",
      "createdAt": "2026-08-22T13:12:02.351Z",
      "updatedAt": "2026-08-22T13:12:02.351Z"
    },
    "event": {
      "id": 10,
      "signalId": "SIG001",
      "receiverId": "RX001",
      "packetId": 8,
      "aspect": "GREEN",
      "messageType": "HEARTBEAT",
      "rawPacket": "1|SIG001|GREEN|8|HEARTBEAT|0|2446",
      "crcReceived": "2446",
      "crcCalculated": "2446",
      "isValid": true,
      "validationError": null,
      "processingStatus": "ACCEPTED",
      "receivedAt": "2026-08-22T13:12:02.351Z"
    }
  }
}
```

#### Error Response (`400 Bad Request`)
```json
{
  "success": false,
  "error": {
    "code": "INVALID_PACKET",
    "message": "CRC-16-CCITT mismatch: expected '2446', received '0000'"
  }
}
```

---

## 2. Signal Endpoints

### List All Signals
- **Endpoint**: `GET /api/v1/signals`
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "count": 1,
    "signals": [
      {
        "signalId": "SIG001",
        "currentAspect": "GREEN",
        "lastPacketId": 8,
        "lastSeen": "2026-08-22T13:12:02.351Z",
        "status": "ONLINE",
        "lastAspectChange": "2026-08-22T13:12:02.351Z",
        "createdAt": "2026-08-22T13:12:02.351Z",
        "updatedAt": "2026-08-22T13:12:02.351Z"
      }
    ]
  }
}
```

### Get Signal Details
- **Endpoint**: `GET /api/v1/signals/:signalId`
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "signalId": "SIG001",
    "currentAspect": "GREEN",
    "lastPacketId": 8,
    "lastSeen": "2026-08-22T13:12:02.351Z",
    "status": "ONLINE",
    "lastAspectChange": "2026-08-22T13:12:02.351Z",
    "createdAt": "2026-08-22T13:12:02.351Z",
    "updatedAt": "2026-08-22T13:12:02.351Z"
  }
}
```

### Get Signal Event History
- **Endpoint**: `GET /api/v1/signals/:signalId/events`
- **Query Parameters**:
  - `limit` (default: 50, max: 500)
  - `offset` (default: 0)
  - `messageType` (optional: `HEARTBEAT` | `ASPECT_UPDATE`)
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "signalId": "SIG001",
    "total": 25,
    "limit": 50,
    "offset": 0,
    "events": [
      {
        "id": 25,
        "signalId": "SIG001",
        "receiverId": "RX001",
        "packetId": 25,
        "aspect": "RED",
        "messageType": "ASPECT_UPDATE",
        "rawPacket": "1|SIG001|RED|25|ASPECT_UPDATE|0|56BC",
        "crcReceived": "56BC",
        "crcCalculated": "56BC",
        "isValid": true,
        "validationError": null,
        "processingStatus": "ACCEPTED",
        "receivedAt": "2026-08-22T13:14:00.000Z"
      }
    ]
  }
}
```

### Get Signal Status Summary
- **Endpoint**: `GET /api/v1/signals/:signalId/status`
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "signalId": "SIG001",
    "currentAspect": "RED",
    "status": "ONLINE",
    "lastSeen": "2026-08-22T13:14:00.000Z",
    "lastPacketId": 25,
    "latestEvent": {
      "id": 25,
      "signalId": "SIG001",
      "receiverId": "RX001",
      "packetId": 25,
      "aspect": "RED",
      "messageType": "ASPECT_UPDATE",
      "rawPacket": "1|SIG001|RED|25|ASPECT_UPDATE|0|56BC",
      "crcReceived": "56BC",
      "crcCalculated": "56BC",
      "isValid": true,
      "validationError": null,
      "processingStatus": "ACCEPTED",
      "receivedAt": "2026-08-22T13:14:00.000Z"
    }
  }
}
```

---

## 3. Receiver Endpoints

### List All Receivers
- **Endpoint**: `GET /api/v1/receivers`
- **Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "count": 1,
    "receivers": [
      {
        "receiverId": "RX001",
        "name": "Receiver RX001",
        "lastSeen": "2026-08-22T13:12:02.351Z",
        "status": "ONLINE",
        "ipAddress": "192.168.1.100",
        "createdAt": "2026-08-22T13:12:02.351Z",
        "updatedAt": "2026-08-22T13:12:02.351Z"
      }
    ]
  }
}
```

### Get Receiver Details
- **Endpoint**: `GET /api/v1/receivers/:receiverId`

### Get Receiver Status
- **Endpoint**: `GET /api/v1/receivers/:receiverId/status`

---

## 4. System Health Endpoint

### Get System Health
- **Endpoint**: `GET /api/v1/health`
- **Response (`200 OK` or `503 Service Unavailable`)**:
```json
{
  "status": "healthy",
  "uptimeSeconds": 1420,
  "timestamp": "2026-08-22T13:15:00.000Z",
  "version": "1.0.0",
  "database": {
    "connected": true,
    "type": "sqlite",
    "path": "/app/data/fogsafe.db"
  },
  "metrics": {
    "totalSignals": 5,
    "activeSignals": 5,
    "totalReceivers": 3,
    "activeReceivers": 3,
    "totalEvents": 320
  },
  "memory": {
    "rss": 45123400,
    "heapTotal": 16777216,
    "heapUsed": 12456780,
    "external": 2500000,
    "arrayBuffers": 120000
  }
}
```
