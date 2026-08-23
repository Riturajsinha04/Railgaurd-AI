import React, { useCallback, useEffect, useMemo, useState } from "react";
import socket from "../socket.js";
import { INITIAL_TRAINS } from "../data/simulationState";

function DemoPilotHUD({ train, advisory, trainUpdate = {} }) {
  const state = { ...train, ...trainUpdate };
  const isRed = state.status === "HALTED" || state.status === "DIVERTED";
  const aspect = isRed ? "RED" : "GREEN";
  const aspectColor = isRed ? "#ff3d5a" : "#42f58d";
  const aspectShadow = isRed ? "0 0 40px rgba(255,0,0,.6)" : "0 0 40px rgba(0,255,0,.6)";

  return (
    <article className="glass-panel" style={{ overflow: "hidden", border: "1px solid " + (isRed ? "rgba(255,61,90,.7)" : "rgba(66,245,141,.55)") }}>
      <header style={{ padding: "14px 16px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
        <div>
          <div className="font-mono-tech" style={{ color: "var(--glow-cyan)", fontSize: "0.68rem", letterSpacing: ".1em" }}>LOCOMOTIVE CAB SIGNALING · {state.id}</div>
          <strong style={{ display: "block", marginTop: 4, color: "var(--text-primary)" }}>{state.name}</strong>
        </div>
        <span className="font-mono-tech" style={{ color: aspectColor, fontSize: "0.7rem", fontWeight: 800 }}>{isRed ? "ALERT / HOLD" : "PROCEED AUTHORIZED"}</span>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(180px,.85fr) minmax(0,1.15fr)", gap: 16, padding: 16 }}>
        <section style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 12, borderRadius: 10, background: "rgba(2,10,16,.72)", border: "1px solid var(--border-subtle)" }}>
          <span className="font-mono-tech" style={{ color: "var(--text-muted)", fontSize: "0.65rem", letterSpacing: ".08em" }}>CAB SIGNAL ASPECT</span>
          <div style={{ width: 108, height: 108, borderRadius: "50%", margin: "16px 0 10px", padding: 10, background: "#060b10", border: "5px solid " + (isRed ? "#812436" : "#167c45"), boxShadow: aspectShadow }}>
            <div style={{ width: "100%", height: "100%", borderRadius: "50%", background: aspectColor, boxShadow: "inset 0 8px 16px rgba(255,255,255,.35), " + aspectShadow }} />
          </div>
          <div className="font-mono-tech" style={{ color: aspectColor, fontSize: "1.05rem", fontWeight: 900, letterSpacing: ".12em" }}>{aspect}</div>
          <span className="font-mono-tech" style={{ color: "var(--text-muted)", fontSize: "0.62rem", marginTop: 5 }}>{isRed ? "EMERGENCY BRAKE / ROUTE HOLD" : "LINE CLEAR / MOVEMENT AUTHORITY"}</span>
          <div style={{ width: "100%", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
            <div className="glass-panel" style={{ padding: 10, background: "rgba(9,15,24,.9)" }}>
              <div className="font-mono-tech" style={{ color: "var(--text-muted)", fontSize: "0.6rem" }}>SPEED</div>
              <strong className="font-mono-tech" style={{ color: isRed ? aspectColor : "var(--glow-cyan)", fontSize: "1.1rem" }}>{state.speedKmh} <small>KM/H</small></strong>
            </div>
            <div className="glass-panel" style={{ padding: 10, background: "rgba(9,15,24,.9)" }}>
              <div className="font-mono-tech" style={{ color: "var(--text-muted)", fontSize: "0.6rem" }}>TRACK SIGNAL</div>
              <strong className="font-mono-tech" style={{ color: aspectColor, fontSize: "1.1rem" }}>{aspect}</strong>
            </div>
          </div>
        </section>

        <section style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
            <div className="glass-panel" style={{ padding: 10 }}><span className="font-mono-tech" style={{ color: "var(--text-muted)", fontSize: ".6rem" }}>POSITION</span><strong className="font-mono-tech" style={{ display: "block", color: "var(--text-primary)", marginTop: 3 }}>{state.positionKm} KM</strong></div>
            <div className="glass-panel" style={{ padding: 10 }}><span className="font-mono-tech" style={{ color: "var(--text-muted)", fontSize: ".6rem" }}>TRACK</span><strong className="font-mono-tech" style={{ display: "block", color: "var(--text-primary)", marginTop: 3, fontSize: ".75rem" }}>{state.track}</strong></div>
          </div>
          <div style={{ flex: 1, minHeight: 190, padding: 14, borderRadius: 8, background: "#080b0f", border: "1px solid rgba(250,204,21,.55)", boxShadow: "inset 0 0 24px rgba(250,204,21,.04)" }}>
            <div className="font-mono-tech" style={{ color: "#facc15", fontSize: "0.7rem", fontWeight: 900, letterSpacing: ".1em", paddingBottom: 9, marginBottom: 12, borderBottom: "1px dashed rgba(250,204,21,.42)" }}>AI DISPATCH ADVISORY TELEX</div>
            <div className="font-mono-tech" style={{ color: "#facc15", fontSize: "0.78rem", lineHeight: 1.7, letterSpacing: ".025em" }}><span style={{ color: "#8f9aa7" }}>&gt;&gt;&gt; [RAILGUARD AI]</span><br />{advisory.message}</div>
          </div>
        </section>
      </div>
    </article>
  );
}

export default function MasterDemo() {
  const [currentStep, setCurrentStep] = useState(null);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const handleSimulationStateUpdate = (step) => {
      setCurrentStep(step || null);
      if (Number.isInteger(step?.step)) {
        setCurrentStepIndex(Math.max(0, Math.min(5, step.step - 1)));
      }
    };
    socket.on("sim_state_update", handleSimulationStateUpdate);
    return () => socket.off("sim_state_update", handleSimulationStateUpdate);
  }, []);

  const triggerStep = useCallback((nextStep) => {
    setCurrentStepIndex(nextStep);
    socket.emit("trigger_sim_step", nextStep);
  }, []);

  const handleNext = useCallback(() => {
    if (currentStepIndex >= 5) {
      setIsPlaying(false);
      return;
    }
    triggerStep(currentStepIndex + 1);
  }, [currentStepIndex, triggerStep]);

  const handlePrev = useCallback(() => {
    if (currentStepIndex <= 0) return;
    triggerStep(currentStepIndex - 1);
  }, [currentStepIndex, triggerStep]);

  useEffect(() => {
    if (!isPlaying) return undefined;
    if (currentStepIndex >= 5) {
      setIsPlaying(false);
      return undefined;
    }

    const intervalId = window.setInterval(handleNext, 8000);
    return () => window.clearInterval(intervalId);
  }, [currentStepIndex, handleNext, isPlaying]);

  const pilotCards = useMemo(() => (currentStep?.driver_portal_messages || []).map((advisory) => {
    const train = INITIAL_TRAINS.find((item) => item.name === advisory.train || item.id === advisory.train);
    return train ? { advisory, train, trainUpdate: currentStep.trains?.ai?.[train.id] || {} } : null;
  }).filter(Boolean), [currentStep]);

  const advice = currentStep?.geminiTriageAdvice;

  return (
    <section className="app-page-wrapper" style={{ width: "100%", maxWidth: 1320, margin: "0 auto", padding: "28px 0" }}>
      <div className="glass-panel flex flex-col items-start justify-between gap-5 p-5 md:flex-row md:items-center" style={{ marginBottom: 18 }}>
        <div className="min-w-0">
          <div className="font-mono-tech glow-text-cyan" style={{ fontSize: "0.75rem", fontWeight: 800, letterSpacing: "0.12em" }}>MASTER DEMO CONTROLLER</div>
          <h1 style={{ margin: "8px 0 12px", color: "var(--text-primary)" }}>RailGuard AI Conflict Resolution</h1>
          {currentStep && <div><div className="font-mono-tech" style={{ color: "var(--glow-amber)", fontSize: "0.75rem" }}>{currentStep.phaseName} · {currentStep.timeLabel}</div><h2 style={{ margin: "6px 0", color: "var(--text-primary)", fontSize: "1.35rem" }}>{currentStep.title}</h2><p style={{ margin: 0, color: "var(--text-secondary)", lineHeight: 1.55 }}>{currentStep.description}</p><p className="font-mono-tech" style={{ margin: "12px 0 0", color: "var(--glow-crimson)", fontSize: "0.78rem" }}>ACTIVE BOTTLENECK: {currentStep.activeBottleneck || "None"}</p></div>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <span className="font-mono-tech rounded border border-white/10 bg-white/5 px-3 py-1 text-xs tracking-widest text-white/70">STEP {currentStepIndex + 1} / 6</span>
          <div className="flex flex-row items-center gap-4">
            <button type="button" onClick={handlePrev} disabled={currentStepIndex === 0} className="font-mono-tech bg-transparent text-white/70 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-35">&lt; Prev</button>
            <button type="button" onClick={() => setIsPlaying((playing) => !playing)} className="flex items-center gap-2 rounded-md bg-emerald-500 px-4 py-2 font-semibold text-white transition hover:bg-emerald-400">{isPlaying ? "❚❚ Pause" : "▶ Auto Play"}</button>
            <button type="button" onClick={handleNext} disabled={currentStepIndex === 5} className="rounded-md bg-cyan-600 px-4 py-2 font-semibold text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-35">Next Event &gt;</button>
          </div>
        </div>
      </div>
      {advice && <div style={{ border: "2px solid var(--glow-mint)", borderRadius: 8, padding: 20, background: "rgba(14,72,46,.18)", marginBottom: 18 }}><div className="font-mono-tech" style={{ color: "var(--glow-mint)", fontWeight: 800, fontSize: "0.75rem", letterSpacing: "0.1em" }}>GEMINI TRIAGE RESOLUTION</div><h2 style={{ margin: "8px 0", color: "var(--text-primary)", fontSize: "1.2rem" }}>{advice.summary}</h2><div className="font-mono-tech" style={{ color: "var(--glow-mint)", fontWeight: 800 }}>ACTION: {advice.action}</div><p style={{ margin: "10px 0 0", color: "var(--text-secondary)", lineHeight: 1.55 }}>{advice.rationale}</p></div>}
      <div><div className="font-mono-tech glow-text-cyan" style={{ fontSize: "0.78rem", fontWeight: 800, letterSpacing: "0.1em", marginBottom: 12 }}>DYNAMIC PILOT GRID</div><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(480px, 1fr))", gap: 16 }}>{pilotCards.map(({ train, advisory, trainUpdate }) => <DemoPilotHUD key={currentStep.step + "-" + train.id} train={train} advisory={advisory} trainUpdate={trainUpdate} />)}</div></div>
    </section>
  );
}
