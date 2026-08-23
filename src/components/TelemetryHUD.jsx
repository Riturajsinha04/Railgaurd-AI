import React, { useEffect, useState } from "react";
import socket from "../socket.js";

export default function TelemetryHUD() {
  const [telemetry, setTelemetry] = useState({ aspect: "GREEN", speed: 75 });

  useEffect(() => {
    function handleGlobalTelemetry(data) {
      if (data?.aspect && Number.isFinite(data?.speed)) setTelemetry(data);
    }

    socket.on("global_telemetry", handleGlobalTelemetry);
    return () => socket.off("global_telemetry", handleGlobalTelemetry);
  }, []);

  const isRed = telemetry.aspect === "RED";
  const aspectLabel = isRed ? "RED // BLOCKAGE AHEAD" : telemetry.aspect;

  return (
    <footer className="hud-bottom-bar" aria-label="Live Operations Telemetry Stream">
      <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
        <div className="hud-telemetry-pill">
          <span className={`hud-dot pulse-glow ${isRed ? "sos" : "claimed"}`} style={{ width: 8, height: 8, borderRadius: "50%", background: isRed ? "var(--glow-crimson)" : "var(--glow-mint)", boxShadow: isRed ? "0 0 10px var(--glow-crimson)" : "0 0 10px var(--glow-mint)" }} />
          <span className="font-mono-tech pulse-glow" style={{ fontSize: "0.78rem", color: isRed ? "var(--glow-crimson)" : "var(--glow-mint)", fontWeight: 700 }}>ASPECT: {aspectLabel}</span>
        </div>
        <div className="hud-telemetry-pill">
          <span className="font-mono-tech" style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>SPEED: <strong style={{ color: isRed ? "var(--glow-crimson)" : "var(--glow-cyan)" }}>{telemetry.speed} KM/H</strong></span>
        </div>
        <div className="hud-telemetry-pill hide-mobile">
          <span className="font-mono-tech" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>VISIBILITY: <span style={{ color: "var(--glow-amber)" }}>&lt; 45m [DENSE FOG]</span></span>
        </div>
      </div>
      <div className="font-mono-tech hide-mobile" style={{ fontSize: "0.72rem", color: "var(--glow-cyan)", opacity: 0.9 }}>⚡ 433MHz CAB TELEMETRY // LIVE</div>
    </footer>
  );
}
