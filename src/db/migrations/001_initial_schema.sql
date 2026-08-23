-- FogSafe Railway Safety System Database Schema (PostgreSQL for Supabase)

-- 1. Signals Table (Stores latest known state of each physical signal)
CREATE TABLE IF NOT EXISTS signals (
  signal_id VARCHAR(32) PRIMARY KEY,
  current_aspect VARCHAR(10) NOT NULL CHECK (current_aspect IN ('RED', 'YELLOW', 'GREEN')),
  last_packet_id BIGINT NOT NULL,
  last_seen TIMESTAMPTZ NOT NULL,
  status VARCHAR(16) NOT NULL CHECK (status IN ('ONLINE', 'DEGRADED', 'OFFLINE', 'UNKNOWN')),
  last_aspect_change TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Receivers Table (Stores registered cab/station receiver gateways)
CREATE TABLE IF NOT EXISTS receivers (
  receiver_id VARCHAR(32) PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  last_seen TIMESTAMPTZ NOT NULL,
  status VARCHAR(16) NOT NULL CHECK (status IN ('ONLINE', 'OFFLINE', 'UNKNOWN')),
  ip_address VARCHAR(45),
  api_key_hash VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Signal Events Table (Immutable audit trail of all received packets)
CREATE TABLE IF NOT EXISTS signal_events (
  id BIGSERIAL PRIMARY KEY,
  signal_id VARCHAR(32) NOT NULL,
  receiver_id VARCHAR(32) NOT NULL,
  packet_id BIGINT NOT NULL,
  aspect VARCHAR(10) NOT NULL,
  message_type VARCHAR(20) NOT NULL,
  raw_packet TEXT NOT NULL,
  crc_received VARCHAR(8) NOT NULL,
  crc_calculated VARCHAR(8) NOT NULL,
  is_valid BOOLEAN NOT NULL DEFAULT true,
  validation_error TEXT,
  processing_status VARCHAR(20) NOT NULL CHECK (processing_status IN ('ACCEPTED', 'DUPLICATE', 'OUT_OF_ORDER', 'REJECTED')),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for high-frequency queries and time-series sorting
CREATE INDEX IF NOT EXISTS idx_events_signal_id_received ON signal_events(signal_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_receiver_id_received ON signal_events(receiver_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_message_type ON signal_events(message_type);
CREATE INDEX IF NOT EXISTS idx_signals_status ON signals(status);
CREATE INDEX IF NOT EXISTS idx_receivers_status ON receivers(status);
