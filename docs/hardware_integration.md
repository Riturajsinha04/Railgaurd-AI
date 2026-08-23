# FogSafe Hardware & Simulation Integration Guide

## 1. System Overview

FogSafe operates as a dual-tier safety system:
1. **Trackside / Signal Transmitter (ESP32 + LoRa SX1278)**
2. **Cab / Station Receiver Gateway (ESP32 + LoRa SX1278 + Wi-Fi)**
3. **FogSafe Backend Server (Node.js + TypeScript + REST API)**

```
+---------------------------+
| Signal Transmitter (ESP32)|
| - Physical buttons (R/Y/G)|
| - Physical LEDs (R/Y/G)   |
| - SX1278 LoRa Module      |
+---------------------------+
              |
              | LoRa RF (868/915/433 MHz)
              v
+---------------------------+
| Receiver Gateway (ESP32)  |
| - SX1278 LoRa Receiver    |
| - Indicator LEDs (R/Y/G)  |
| - Buzzer Warning System   |
| - Wi-Fi Station Mode      |
+---------------------------+
              |
              | Wi-Fi / HTTPS (JSON Ingestion)
              v
+---------------------------+
|      FogSafe Backend      |
| - CRC-16-CCITT Validator  |
| - State & Sequence Engine |
| - Persistent Audit DB     |
| - Monitoring APIs         |
+---------------------------+
```

---

## 2. Packet Format & CRC-16-CCITT Algorithm

### Structure
```
VERSION|SIGNAL_ID|ASPECT|PACKET_ID|MESSAGE_TYPE|0|CRC16
```

- **VERSION**: Currently `1`
- **SIGNAL_ID**: Unique identifier (e.g., `SIG001`)
- **ASPECT**: `RED` | `YELLOW` | `GREEN`
- **PACKET_ID**: Incrementing sequence integer
- **MESSAGE_TYPE**: `HEARTBEAT` | `ASPECT_UPDATE`
- **0**: Reserved field (always `0`)
- **CRC16**: 4-character uppercase Hex CRC-16-CCITT computed over `VERSION|SIGNAL_ID|ASPECT|PACKET_ID|MESSAGE_TYPE|0`

### Hardware C/C++ (ESP32) Implementation
```cpp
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
```

### Backend TypeScript Implementation
```typescript
export function calculateCrc16(input: string): string {
  let crc = 0xFFFF;
  for (let i = 0; i < input.length; i++) {
    const byte = input.charCodeAt(i);
    crc ^= (byte << 8);
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
      } else {
        crc = (crc << 1) & 0xFFFF;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
```

---

## 3. How the Physical Receiver Connects to the Backend

In a physical deployment, the Receiver ESP32 receives the LoRa packet over SPI via the SX1278 module. Upon receiving a packet:
1. The ESP32 updates its local indicators (LEDs and buzzer).
2. The ESP32 formats an HTTP POST request to the backend:

```cpp
#include <WiFi.h>
#include <HTTPClient.h>

void forwardPacketToBackend(String rawPacket, String receiverId) {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.begin("http://backend-server-ip:3000/api/v1/ingest/packet");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Receiver-Id", receiverId);
  
  String jsonPayload = "{\"packet\":\"" + rawPacket + "\"}";
  int httpCode = http.POST(jsonPayload);
  
  if (httpCode > 0) {
    String response = http.getString();
    Serial.println("Backend response: " + response);
  } else {
    Serial.println("HTTP POST failed: " + String(httpCode));
  }
  http.end();
}
```

---

## 4. How the Current Wokwi Simulation Works (Without Real LoRa)

Since Wokwi is a browser-based simulation environment that does not execute peer-to-peer RF physics between separate simulation windows, the SX1278 module exists in Wokwi as an architectural placeholder.

### Demonstrating the Hackathon Project
1. **Transmitter Serial Monitor**:
   The Wokwi transmitter runs and prints:
   ```
   LORA_TX:1|SIG001|GREEN|8|HEARTBEAT|0|2446
   ```
2. **Backend Ingestion**:
   Using the built-in CLI Simulator or `curl`, the generated packet is submitted directly to `POST /api/v1/ingest/packet`.
3. **Real-time Monitoring**:
   Querying `GET /api/v1/signals/SIG001` or `GET /api/v1/health` displays the active state, aspect changes, and latency metrics in real time.
