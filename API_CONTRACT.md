# FogSafe Railway API Contract (v1)

This document specifies the exact API contract for:
1. **Trackside Signal ESP32 Transmitter / Gateway** (`POST /api/v1/ingest/packet`)
2. **Train Cab & Station ESP32 Receiver** (`GET /api/v1/signals/:signalId/status`)
3. **Operations & Monitoring Dashboard** (`GET /api/v1/signals`, `GET /api/v1/health`)

---

## 1. Hardware Packet Protocol Specification

The raw packet transmitted by the ESP32 follows this exact 7-field structure:

```
VERSION|SIGNAL_ID|ASPECT|PACKET_ID|MESSAGE_TYPE|0|CRC16
```

### Field Definitions
| Index | Field | Allowed Values | Description | Example |
|---|---|---|---|---|
| 0 | `VERSION` | `1` | Protocol major version | `1` |
| 1 | `SIGNAL_ID` | `^[A-Za-z0-9_-]{1,32}$` | Unique trackside signal identifier | `SIG001` |
| 2 | `ASPECT` | `RED`, `YELLOW`, `GREEN` | Current physical signal light state | `GREEN` |
| 3 | `PACKET_ID` | `0` to `2147483647` | Monotonically increasing packet counter | `8` |
| 4 | `MESSAGE_TYPE` | `HEARTBEAT`, `ASPECT_UPDATE` | Packet operational category | `HEARTBEAT` |
| 5 | `RESERVED` | `0` | Reserved sequence/control field | `0` |
| 6 | `CRC16` | 4-character uppercase Hex | CRC-16-CCITT checksum over tokens 0–5 | `2446` |

### CRC-16-CCITT Computation Rule
- **Algorithm**: CRC-16-CCITT (MSB-first)
- **Polynomial**: `0x1021` ($X^{16} + X^{12} + X^5 + 1$)
- **Initial Value**: `0xFFFF`
- **Computed Over**: String before the last delimiter: `VERSION|SIGNAL_ID|ASPECT|PACKET_ID|MESSAGE_TYPE|0`
- **Output**: 4-digit hexadecimal formatted in uppercase.

---

## 2. Ingestion Endpoint (Used by Signal Transmitter)

### `POST /api/v1/ingest/packet`

Submits a newly generated or relayed railway signal packet to the backend.

- **Method**: `POST`
- **Path**: `/api/v1/ingest/packet`
- **Authentication**: `X-API-Key: <TRANSMITTER_API_KEY>` or `Authorization: Bearer <TRANSMITTER_API_KEY>` (Mandatory in production)
- **Request Headers**:
  - `Content-Type: application/json`
  - `X-API-Key: <TRANSMITTER_API_KEY>`
  - `X-Receiver-Id: RX001` *(Optional identity of the ingesting receiver/gateway)*

#### Request Body
```json
{
  "packet": "1|SIG001|GREEN|8|HEARTBEAT|0|2446"
}
```
*(Alias `"rawPacket"` is also supported)*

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
      "ipAddress": "192.168.1.50",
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

#### Duplicate / Out-of-Order Response (`200 OK`)
When duplicate or minor out-of-order packets arrive, the response returns `200 OK` with `status: "DUPLICATE"` or `status: "OUT_OF_ORDER"` without raising an error:
```json
{
  "success": true,
  "data": {
    "status": "DUPLICATE",
    "message": "Duplicate packet ID 8 ignored for signal SIG001",
    "signalId": "SIG001",
    "receiverId": "RX001",
    "packetId": 8,
    "aspect": "GREEN",
    "messageType": "HEARTBEAT",
    "signalState": { ... }
  }
}
```

#### Error Responses
- **`400 Bad Request` (Invalid CRC or Malformed Packet)**:
  ```json
  {
    "success": false,
    "error": {
      "code": "INVALID_PACKET",
      "message": "CRC-16-CCITT mismatch: expected '2446', received 'DEAD'"
    }
  }
  ```
- **`401 Unauthorized` (Missing or Invalid API Key)**:
  ```json
  {
    "success": false,
    "error": {
      "code": "INVALID_CREDENTIALS",
      "message": "Unauthorized: The provided transmitter API key is invalid"
    }
  }
  ```

---

## 3. Signal Query Endpoint (Used by Train Cab Receiver)

### `GET /api/v1/signals/:signalId/status`

Retrieves the current validated state of a specific railway signal.

- **Method**: `GET`
- **Path**: `/api/v1/signals/:signalId/status` (e.g. `/api/v1/signals/SIG001/status`)
- **Authentication**: `X-API-Key: <RECEIVER_API_KEY>` (If `RECEIVER_API_KEY` is configured)
- **Request Headers**:
  - `Accept: application/json`
  - `X-API-Key: <RECEIVER_API_KEY>` *(Optional if not enforced)*

#### Success Response (`200 OK`)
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

#### Error Responses
- **`404 Not Found`**:
  ```json
  {
    "success": false,
    "error": {
      "code": "SIGNAL_NOT_FOUND",
      "message": "Signal with ID 'SIG999' not found"
    }
  }
  ```

---

## 4. Hardware ESP32 Firmware Implementation Snippets

### A. Transmitter ESP32 (Arduino C++)
```cpp
#include <WiFi.h>
#include <HTTPClient.h>

const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";
const char* backendUrl = "https://your-backend.railway.app/api/v1/ingest/packet";
const char* transmitterApiKey = "YOUR_TRANSMITTER_API_KEY"; // openssl rand -hex 32

uint16_t calculateCRC16(const String &str) {
  uint16_t crc = 0xFFFF;
  for (unsigned int i = 0; i < str.length(); i++) {
    uint8_t byte = (uint8_t)str.charAt(i);
    crc ^= ((uint16_t)byte << 8);
    for (uint8_t j = 0; j < 8; j++) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
      } else {
        crc = (crc << 1) & 0xFFFF;
      }
    }
  }
  return crc;
}

String buildAndSendPacket(String signalId, String aspect, uint32_t packetId, String msgType) {
  String payload = "1|" + signalId + "|" + aspect + "|" + String(packetId) + "|" + msgType + "|0";
  uint16_t crc = calculateCRC16(payload);
  
  char crcHex[5];
  sprintf(crcHex, "%04X", crc);
  String fullPacket = payload + "|" + String(crcHex);
  
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(backendUrl);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("X-API-Key", transmitterApiKey);
    
    String jsonBody = "{\"packet\":\"" + fullPacket + "\"}";
    int httpCode = http.POST(jsonBody);
    
    if (httpCode == 200) {
      Serial.println("[FOGSAFE TX] Packet acknowledged: " + fullPacket);
    } else {
      Serial.printf("[FOGSAFE TX ERROR] Code: %d, Response: %s\n", httpCode, http.getString().c_str());
    }
    http.end();
  }
  return fullPacket;
}
```

### B. Receiver ESP32 (Arduino C++)
```cpp
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

#define PIN_RED_LED    25
#define PIN_YELLOW_LED 26
#define PIN_GREEN_LED  27
#define PIN_BUZZER     14

const char* statusUrl = "https://your-backend.railway.app/api/v1/signals/SIG001/status";
const char* receiverApiKey = "YOUR_RECEIVER_API_KEY"; // Optional

void applyHardwareOutputs(String aspect, String status) {
  // Turn off all LEDs first
  digitalWrite(PIN_RED_LED, LOW);
  digitalWrite(PIN_YELLOW_LED, LOW);
  digitalWrite(PIN_GREEN_LED, LOW);
  digitalWrite(PIN_BUZZER, LOW);

  if (status == "OFFLINE") {
    // Safety fail-safe: Sound buzzer intermittently on signal offline
    digitalWrite(PIN_RED_LED, HIGH);
    digitalWrite(PIN_BUZZER, HIGH);
    return;
  }

  if (aspect == "RED") {
    digitalWrite(PIN_RED_LED, HIGH);
    digitalWrite(PIN_BUZZER, HIGH); // Alarm on RED stop signal in fog
  } else if (aspect == "YELLOW") {
    digitalWrite(PIN_YELLOW_LED, HIGH);
    // Pulsed warning buzzer for caution
  } else if (aspect == "GREEN") {
    digitalWrite(PIN_GREEN_LED, HIGH);
    digitalWrite(PIN_BUZZER, LOW);  // Clear signal
  }
}

void pollSignalState() {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.begin(statusUrl);
  if (strlen(receiverApiKey) > 0) {
    http.addHeader("X-API-Key", receiverApiKey);
  }

  int httpCode = http.GET();
  if (httpCode == 200) {
    String payload = http.getString();
    StaticJsonDocument<512> doc;
    deserializeJson(doc, payload);

    String aspect = doc["data"]["currentAspect"].as<String>();
    String status = doc["data"]["status"].as<String>();

    Serial.printf("[FOGSAFE RX] Signal SIG001 Aspect: %s | Status: %s\n", aspect.c_str(), status.c_str());
    applyHardwareOutputs(aspect, status);
  }
  http.end();
}
```
