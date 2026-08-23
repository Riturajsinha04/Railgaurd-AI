import React, { useEffect, useRef, useState } from "react";
import socket from "../socket.js";

const RED_ADVISORY = "AI REROUTE ADVICE: RED aspect confirmed ahead. Reduce to a controlled stop, hold movement authority, and accept the Loop Line 2 diversion when cleared by OCC.";

function normalizeAspect(value) {
  const aspect = String(value || "").toUpperCase();
  return ["GREEN", "YELLOW", "RED"].includes(aspect) ? aspect : "GREEN";
}

export default function PilotPage() {
  const [telemetry, setTelemetry] = useState({
    visibility: "< 45m",
    signalState: "GREEN",
    signal: "GREEN",
    sector: "100KM NORTH BLOCK",
    zone: "Fog Zone 3 - Northern Corridor",
    timestamp: "12:00:00"
  });
  const [dynamicSpeed, setDynamicSpeed] = useState(78);
  const [rawAiAdvice, setRawAiAdvice] = useState("");
  const [displayedAdvice, setDisplayedAdvice] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [approvalStatus, setApprovalStatus] = useState("");
  const [aiAdvisory, setAiAdvisory] = useState(null);
  const typewriterTimerRef = useRef(null);

  const aspect = normalizeAspect(telemetry.signalState || telemetry.signal);
  const isRed = aspect === "RED";
  const aspectColors = {
    GREEN: { main: "#42f58d", border: "#167c45", text: "LINE CLEAR" },
    YELLOW: { main: "#facc15", border: "#8a6810", text: "CAUTION" },
    RED: { main: "#ff3d5a", border: "#812436", text: "EMERGENCY BRAKE" }
  };
  const aspectStyle = aspectColors[aspect];

  useEffect(() => {
    function applyTelemetry(data) {
      if (!data) return;
      const nextAspect = normalizeAspect(data.aspect || data.signalState || data.signal);
      setTelemetry((previous) => ({
        ...previous,
        ...data,
        signalState: nextAspect,
        signal: nextAspect
      }));
    }

    function handleStateUpdate(fullState) {
      applyTelemetry(fullState?.telemetry);
    }

    function handleHardwareTelemetry(data) {
      applyTelemetry({ ...data, signalState: data?.aspect || data?.signalState || data?.signal });
    }

    function handleGlobalTelemetry({ aspect: nextAspect, speed }) {
      applyTelemetry({ signalState: nextAspect, signal: nextAspect });
      if (Number.isFinite(speed)) setDynamicSpeed(speed);
    }

    function handlePilotAiAdvisory(advisory) {
      if (advisory) setAiAdvisory(advisory);
    }

    socket.on("state_update", handleStateUpdate);
    socket.on("telemetry_update", applyTelemetry);
    socket.on("hardware_telemetry", handleHardwareTelemetry);
    socket.on("global_telemetry", handleGlobalTelemetry);
    socket.on("pilot_ai_advisory", handlePilotAiAdvisory);

    return () => {
      socket.off("state_update", handleStateUpdate);
      socket.off("telemetry_update", applyTelemetry);
      socket.off("hardware_telemetry", handleHardwareTelemetry);
      socket.off("global_telemetry", handleGlobalTelemetry);
      socket.off("pilot_ai_advisory", handlePilotAiAdvisory);
    };
  }, []);

  useEffect(() => {
    setApprovalStatus("");
    setAiAdvisory((previous) => isRed ? previous || { resolution: RED_ADVISORY } : null);
  }, [isRed]);

  useEffect(() => {
    const advisoryText = typeof aiAdvisory === "string"
      ? aiAdvisory
      : aiAdvisory?.resolution || aiAdvisory?.advisory || aiAdvisory?.message || "";
    setRawAiAdvice(advisoryText);
  }, [aiAdvisory]);

  useEffect(() => {
    if (typewriterTimerRef.current) {
      window.clearInterval(typewriterTimerRef.current);
    }

    if (!rawAiAdvice) {
      setDisplayedAdvice("");
      setIsTyping(false);
      return undefined;
    }

    setDisplayedAdvice("");
    setIsTyping(true);
    let characterIndex = 0;
    typewriterTimerRef.current = window.setInterval(() => {
      characterIndex += 1;
      setDisplayedAdvice(rawAiAdvice.slice(0, characterIndex));
      if (characterIndex >= rawAiAdvice.length) {
        window.clearInterval(typewriterTimerRef.current);
        setIsTyping(false);
      }
    }, 16);

    return () => {
      if (typewriterTimerRef.current) window.clearInterval(typewriterTimerRef.current);
    };
  }, [rawAiAdvice]);

  function approveAiSuggestion() {
    setAiAdvisory(null);
    setApprovalStatus("AI suggestion approved.");
  }

  return (
    <div className="app-page-wrapper">
      <header className="glass-panel" style={{ padding: "16px 22px", marginBottom: 24, borderTop: "none" }}>
        <div className="font-mono-tech glow-text-mint" style={{ fontSize: "0.9rem", fontWeight: 800, letterSpacing: ".16em" }}>FOG DETECTION</div>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 24 }}>
        <section className="signal-beacon-glass" style={{ borderColor: aspectStyle.border }}>
          <div style={{ width: "100%", display: "flex", justifyContent: "space-between", marginBottom: 20 }}>
            <span className="font-mono-tech" style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>CAB SIGNAL ASPECT</span>
            <span className="font-mono-tech" style={{ fontSize: "0.75rem", color: aspectStyle.main, fontWeight: 700 }}>{aspect}</span>
          </div>

          <div style={{ width: 164, height: 164, borderRadius: "50%", padding: 15, background: "#060b10", border: "7px solid " + aspectStyle.border, boxShadow: "0 0 40px " + aspectStyle.main + "99", margin: "4px auto 18px" }}>
            <div style={{ width: "100%", height: "100%", borderRadius: "50%", background: aspectStyle.main, boxShadow: "inset 0 12px 25px rgba(255,255,255,.34), 0 0 40px " + aspectStyle.main }} />
          </div>

          <div className="signal-aspect-title" style={{ color: aspectStyle.main }}>{aspectStyle.text}</div>
          <div style={{ fontSize: "0.9rem", color: "var(--text-secondary)", maxWidth: 360, marginBottom: 24, textAlign: "center" }}>
            {aspect === "GREEN" && "Movement authority confirmed through the fog-protected block."}
            {aspect === "YELLOW" && "Caution aspect active. Restrict speed and prepare for the next signal."}
            {isRed && "RED aspect active. Controlled braking sequence in progress."}
          </div>

          <div style={{ width: "100%", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, paddingTop: 20, borderTop: "1px solid var(--border-subtle)" }}>
            <div className="glass-panel" style={{ padding: "14px 16px", textAlign: "left" }}>
              <span className="font-mono-tech" style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>TRACK SIGNAL</span>
              <div className="font-mono-tech" style={{ fontSize: "1.4rem", fontWeight: 800, color: aspectStyle.main, marginTop: 2 }}>{aspect}</div>
            </div>
            <div className="glass-panel" style={{ padding: "14px 16px", textAlign: "left" }}>
              <span className="font-mono-tech" style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>SPEED</span>
              <div className="font-mono-tech" style={{ fontSize: "1.4rem", fontWeight: 800, color: aspectStyle.main, marginTop: 2 }}>{dynamicSpeed} KM/H</div>
            </div>
            <div className="glass-panel" style={{ padding: "14px 16px", textAlign: "left" }}>
              <span className="font-mono-tech" style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>FOG VISIBILITY</span>
              <div className="font-mono-tech glow-text-amber" style={{ fontSize: "1.1rem", fontWeight: 700, marginTop: 4 }}>{telemetry.visibility}</div>
            </div>
            <div className="glass-panel" style={{ padding: "14px 16px", textAlign: "left" }}>
              <span className="font-mono-tech" style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>BLOCK SECTOR</span>
              <div className="font-mono-tech" style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--text-primary)", marginTop: 6 }}>{telemetry.sector}</div>
            </div>
          </div>
        </section>

        <section className="glass-panel" style={{ padding: 24, display: "flex", flexDirection: "column", minHeight: 490 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, paddingBottom: 12, borderBottom: "1px dashed var(--border-subtle)" }}>
            <div>
              <span className="font-mono-tech" style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--text-primary)" }}>AI DISPATCH ADVISORY TELEX</span>
              <div className="font-mono-tech" style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: 2 }}>AGENTIC TRIAGE & COLLISION MITIGATION CHANNEL</div>
            </div>
            <span className="status-badge-spatial font-mono-tech" style={{ color: aiAdvisory ? "#ffa4b2" : "var(--text-muted)" }}>{aiAdvisory ? (isTyping ? "STREAMING..." : "AI ADVISORY") : "IDLE"}</span>
          </div>

          <div id="ai-advice-text" className="font-mono-tech" style={{ flex: 1, padding: 16, background: "rgba(6,9,14,.75)", borderRadius: 10, border: "1px solid " + (isRed ? "rgba(255,42,85,.45)" : "rgba(255,255,255,.12)"), color: isRed ? "#ffa4b2" : "var(--text-muted)", fontSize: "0.95rem", lineHeight: 1.7, whiteSpace: "pre-wrap", minHeight: 220 }}>
            {aiAdvisory ? <><div style={{ color: "var(--text-muted)", fontSize: "0.75rem", marginBottom: 8 }}>&gt;&gt;&gt; [RAILGUARD AI TRIAGE DISPATCH]</div>{displayedAdvice}{isTyping && <span className="typewriter-cursor" />}</> : <span style={{ opacity: .65 }}>IDLE — NO ACTIVE AI ADVISORY</span>}
          </div>

          {aiAdvisory && <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
            <button type="button" onClick={approveAiSuggestion} className="btn-spatial btn-spatial-mint font-mono-tech" style={{ padding: "13px 18px" }}>APPROVE AI SUGGESTION</button>
          </div>}
          {approvalStatus && <div className="font-mono-tech" style={{ color: "var(--glow-mint)", fontSize: "0.75rem", marginTop: 12, textAlign: "right" }}>{approvalStatus}</div>}
        </section>
      </div>
    </div>
  );
}
