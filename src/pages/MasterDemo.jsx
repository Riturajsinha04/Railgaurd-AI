import React, { useEffect, useMemo, useState } from "react";
import socket from "../socket.js";
import { INITIAL_TRAINS } from "../data/simulationState";

const statusColors = {
  ON_TIME: "var(--glow-mint, #32f5a0)",
  DELAYED: "var(--glow-amber, #f5b942)",
  HALTED: "var(--glow-crimson, #ff4d6d)",
  REGULATED: "var(--glow-cyan, #35c7ff)",
  DIVERTED: "var(--glow-cyan, #35c7ff)",
};

function PilotAdvisoryCard({ train, advisory, trainUpdate = {} }) {
  const state = { ...train, ...trainUpdate };
  const statusColor = statusColors[state.status] || "var(--text-secondary, #cbd5e1)";

  return (
    <article className="glass-panel" style={{ padding: 18, border: `1px solid ${statusColor}`, minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 12 }}>
        <div>
          <div className="font-mono-tech" style={{ color: "var(--glow-cyan, #35c7ff)", fontSize: "0.72rem", letterSpacing: "0.08em" }}>
            LOCO PILOT HUD · {state.id}
          </div>
          <h3 style={{ margin: "5px 0 0", fontSize: "1.05rem", color: "var(--text-primary, #fff)" }}>{state.name}</h3>
        </div>
        <span className="font-mono-tech" style={{ color: statusColor, fontSize: "0.72rem", fontWeight: 800 }}>{state.status}</span>
      </div>

      <div className="font-mono-tech" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, margin: "16px 0", fontSize: "0.72rem", color: "var(--text-muted, #94a3b8)" }}>
        <span>SPD<br /><strong style={{ color: "var(--text-primary, #fff)" }}>{state.speedKmh} km/h</strong></span>
        <span>POS<br /><strong style={{ color: "var(--text-primary, #fff)" }}>{state.positionKm} km</strong></span>
        <span>TRACK<br /><strong style={{ color: "var(--text-primary, #fff)" }}>{state.track}</strong></span>
      </div>

      <div style={{ background: "rgba(4, 18, 15, 0.78)", border: "1px solid var(--glow-mint, #32f5a0)", borderRadius: 6, padding: 12 }}>
        <div className="font-mono-tech" style={{ color: "var(--glow-mint, #32f5a0)", fontSize: "0.68rem", fontWeight: 800, letterSpacing: "0.08em", marginBottom: 8 }}>
          AI DISPATCH ADVISORY TELEX
        </div>
        <p className="font-mono-tech" style={{ margin: 0, color: "#d7ffe9", fontSize: "0.78rem", lineHeight: 1.55 }}>{advisory.message}</p>
      </div>
    </article>
  );
}

export default function MasterDemo() {
  const [currentStep, setCurrentStep] = useState(null);

  useEffect(() => {
    const handleSimulationStateUpdate = (step) => setCurrentStep(step || null);
    socket.on("sim_state_update", handleSimulationStateUpdate);
    return () => socket.off("sim_state_update", handleSimulationStateUpdate);
  }, []);

  const pilotCards = useMemo(() => {
    const messages = currentStep?.driver_portal_messages || [];
    return messages.map((advisory) => {
      // The simulation-state keys are canonical: messages use a display name,
      // while per-step updates use the immutable TrainState id.
      const train = INITIAL_TRAINS.find((item) => item.name === advisory.train || item.id === advisory.train);
      if (!train) return null;
      return { advisory, train, trainUpdate: currentStep.trains?.ai?.[train.id] || {} };
    }).filter(Boolean);
  }, [currentStep]);

  const advice = currentStep?.geminiTriageAdvice;

  return (
    <section className="app-page-wrapper" style={{ width: "100%", maxWidth: 1280, margin: "0 auto", padding: "28px 0" }}>
      <div className="glass-panel" style={{ padding: 22, marginBottom: 18 }}>
        <div className="font-mono-tech glow-text-cyan" style={{ fontSize: "0.75rem", fontWeight: 800, letterSpacing: "0.12em" }}>MASTER DEMO CONTROLLER</div>
        <h1 style={{ margin: "8px 0 16px", color: "var(--text-primary, #fff)" }}>RailGuard AI Conflict Resolution</h1>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: 8 }}>
          {Array.from({ length: 6 }, (_, index) => (
            <button key={index} type="button" onClick={() => socket.emit("trigger_sim_step", index)} className="font-mono-tech" style={{ padding: "10px 6px", cursor: "pointer", borderRadius: 6, border: `1px solid ${currentStep?.step === index + 1 ? "var(--glow-mint, #32f5a0)" : "rgba(148,163,184,.45)"}`, background: currentStep?.step === index + 1 ? "rgba(50,245,160,.14)" : "rgba(15,23,42,.55)", color: "var(--text-primary, #fff)" }}>
              Step {index + 1}
            </button>
          ))}
        </div>
        {currentStep ? (
          <div style={{ marginTop: 18 }}>
            <div className="font-mono-tech" style={{ color: "var(--glow-amber, #f5b942)", fontSize: "0.75rem" }}>{currentStep.phaseName} · {currentStep.timeLabel}</div>
            <h2 style={{ margin: "6px 0", color: "var(--text-primary, #fff)", fontSize: "1.35rem" }}>{currentStep.title}</h2>
            <p style={{ margin: 0, color: "var(--text-secondary, #cbd5e1)", lineHeight: 1.55 }}>{currentStep.description}</p>
            <p className="font-mono-tech" style={{ margin: "12px 0 0", color: "var(--glow-crimson, #ff4d6d)", fontSize: "0.78rem" }}>ACTIVE BOTTLENECK: {currentStep.activeBottleneck || "None"}</p>
          </div>
        ) : <p style={{ margin: "18px 0 0", color: "var(--text-muted, #94a3b8)" }}>Connecting to the simulation controller…</p>}
      </div>

      {advice && (
        <div style={{ border: "2px solid var(--glow-mint, #32f5a0)", borderRadius: 8, padding: 20, background: "rgba(14, 72, 46, .18)", marginBottom: 18 }}>
          <div className="font-mono-tech" style={{ color: "var(--glow-mint, #32f5a0)", fontWeight: 800, fontSize: "0.75rem", letterSpacing: "0.1em" }}>GEMINI TRIAGE RESOLUTION</div>
          <h2 style={{ margin: "8px 0", color: "var(--text-primary, #fff)", fontSize: "1.2rem" }}>{advice.summary}</h2>
          <div className="font-mono-tech" style={{ color: "var(--glow-mint, #32f5a0)", fontWeight: 800 }}>ACTION: {advice.action}</div>
          <p style={{ margin: "10px 0 0", color: "var(--text-secondary, #cbd5e1)", lineHeight: 1.55 }}>{advice.rationale}</p>
        </div>
      )}

      <div>
        <div className="font-mono-tech glow-text-cyan" style={{ fontSize: "0.78rem", fontWeight: 800, letterSpacing: "0.1em", marginBottom: 12 }}>DYNAMIC PILOT GRID</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
          {pilotCards.map(({ train, advisory, trainUpdate }) => <PilotAdvisoryCard key={`${currentStep.step}-${train.id}`} train={train} trainUpdate={trainUpdate} advisory={advisory} />)}
        </div>
      </div>
    </section>
  );
}
