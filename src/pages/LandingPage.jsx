import React from "react";
import TrainScroll from "../components/TrainScroll.jsx";
import { Cpu, Shield, Radio } from "lucide-react";

/**
 * LandingPage — Master Cinematic RailGuard Scrollytelling Experience
 * Combines 240-frame hardware-rendered train canvas with live telemetry docks.
 */
export default function LandingPage({ telemetry }) {
  return (
    <div className="min-h-screen w-full flex flex-col overflow-y-auto overflow-x-hidden relative">
      {/* 1. Ultra-Luxurious Sticky Scrollytelling Sequence */}
      <TrainScroll telemetry={telemetry} />

      {/* 2. Technical Architecture & Live Telemetry Dock */}
      <div className="landing-content" style={{ maxWidth: 1120, margin: "0 auto", padding: "80px 24px 140px" }}>
        {/* Three Core Pillars */}
        <section className="landing-section" style={{ marginBottom: 64 }}>
          <div style={{ marginBottom: 32 }}>
            <span className="font-mono-tech glow-text-cyan" style={{ fontSize: "0.75rem", letterSpacing: "0.12em" }}>
              04 // HARDWARE & NETWORK TOPOLOGY
            </span>
            <h2 style={{ fontSize: "clamp(2rem, 4vw, 3rem)", marginTop: 6 }}>
              Three Unified Operations Pillars
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: "1rem", marginTop: 6, maxWidth: 680 }}>
              Zero-optical railway architecture designed to eliminate collision risk and dispatch friction across dense fog corridors.
            </p>
          </div>

          <div className="pillar-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 20 }}>
            <div className="glass-panel" style={{ padding: 28 }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(250, 237, 38, 0.12)", border: "1px solid rgba(250, 237, 38, 0.32)", display: "grid", placeItems: "center", marginBottom: 18 }}>
                <Cpu style={{ width: 22, height: 22, color: "var(--glow-cyan)" }} />
              </div>
              <h3 style={{ fontSize: "1.2rem", marginBottom: 8 }}>ESP32 + LoRa Mesh</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.92rem", lineHeight: 1.65 }}>
                Trackside battery/solar clamp-on nodes broadcasting physical lamp aspects directly to loco-cabs without altering legacy signaling circuits.
              </p>
            </div>

            <div className="glass-panel" style={{ padding: 28 }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(0, 245, 155, 0.12)", border: "1px solid rgba(0, 245, 155, 0.30)", display: "grid", placeItems: "center", marginBottom: 18 }}>
                <Shield style={{ width: 22, height: 22, color: "var(--glow-mint)" }} />
              </div>
              <h3 style={{ fontSize: "1.2rem", marginBottom: 8 }}>Real-Time State Bus</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.92rem", lineHeight: 1.65 }}>
                Sub-15ms WebSocket pipeline connecting passenger emergency SOS triggers, seat swaps, and catering manifests directly to TTE screens.
              </p>
            </div>

            <div className="glass-panel" style={{ padding: 28 }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(212, 139, 112, 0.14)", border: "1px solid rgba(212, 139, 112, 0.32)", display: "grid", placeItems: "center", marginBottom: 18 }}>
                <Radio style={{ width: 22, height: 22, color: "var(--glow-amber)" }} />
              </div>
              <h3 style={{ fontSize: "1.2rem", marginBottom: 8 }}>Agentic AI Triage</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.92rem", lineHeight: 1.65 }}>
                RailGuard AI ingests in-memory sector delay and freight SLA context to deliver legally vetted loop-line hold recommendations.
              </p>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
