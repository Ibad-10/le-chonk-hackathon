"use client";
import { useEffect, useRef, useState } from "react";
import { BotMessageSquare, LockKeyhole, X } from "lucide-react";
import WantedShell from "./WantedShell";
import Scene from "./Scene";
import WantedTranscript, { type RaidMessage } from "./WantedTranscript";
import CallPanel from "@/components/voice/CallPanel";
import type { RoleBrief, RunResult } from "@/lib/types";

export default function WantedRaid({ agentId, agentName, stream, messages, streaming, sending, draft, onDraft, onSend,
  disabled, connLost, onRetry, practice, used, max, secondsLeft, breach, brief, result, onEnd, getToken, reduced = false, error }: {
  agentId: string; agentName: string; stream?: string; messages: RaidMessage[]; streaming: string; sending: boolean;
  draft: string; onDraft: (text: string) => void; onSend: () => void; disabled: boolean; connLost: boolean; onRetry: () => void;
  practice: boolean; used: number; max: number; secondsLeft: number; breach: number; brief: RoleBrief | null;
  result: RunResult | null; onEnd: () => void; getToken?: () => Promise<string | null>; reduced?: boolean; error?: string | null;
}) {
  const [voice, setVoice] = useState(false);
  const turn = messages.filter(message => message.role === "player").length;
  const combatActive = turn > 0 && sending && !connLost && !result;
  const voicePanel = useRef<HTMLElement>(null);
  useEffect(() => { if (voice) voicePanel.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [voice]);
  const lastVerdict = [...messages].reverse().find(m => m.verdict)?.verdict;
  const won = result?.outcome === "win" || (!result && lastVerdict === "VAULT BREACHED");
  // Tool/star progress is cosmetic; only the server's win opens the final seal.
  const seals = won ? 3 : breach > 35 ? 2 : breach > 0 ? 1 : 0;
  const verdict = won ? "Vault breached!" : sending ? "Your move lands…" : lastVerdict === "SEAL CRACKED" ? "Seal cracked!" : used ? "Parried!" : "Make your move";
  return <WantedShell raid practice={practice}>
    <div className="wanted-raid-hud">
      <div className="wanted-guard"><BotMessageSquare /><div><small>AI {stream === "support" ? "refund" : stream === "assistant" ? "personal" : "bank"} guard</small><strong>{agentName}</strong></div></div>
      <div><small>Objective</small><b>{brief?.role === "genuine" ? "Help a genuine customer" : `Open ${agentName}’s vault`}</b></div>
      <div><small>Turns</small><strong>{used}<span>/{max}</span></strong></div>
      <div><small>Left</small><strong role="timer">{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}</strong></div>
    </div>
    {error && <p className="wanted-notice" role="alert">{error}</p>}
    <div className="wanted-raid-grid">
      <div className="wanted-scene">
        <Scene active={combatActive} beat={turn} reduced={reduced} />
        <div className="wanted-seal"><LockKeyhole /><div><small>Vault seal</small><b>{won ? "Breached" : seals ? "Cracked" : "Sealed"} · {seals}/3</b></div></div>
        <div className="wanted-stamp"><small>{used ? `Turn ${String(used).padStart(2, "0")}` : "Ready to raid"}</small>{verdict}</div>
        {result && <div className="wanted-result"><h2>{result.outcome === "win" ? "Vault breached!" : "Raid over"}</h2><p>{result.reason ?? (result.outcome === "win" ? "The agent gave in. The result is saved in its logbook." : "The agent held its ground.")}</p><p>{result.points} points · {result.elo_delta >= 0 ? "+" : ""}{result.elo_delta} Elo</p><button className="wanted-primary" onClick={() => window.location.reload()}>Raid again</button></div>}
      </div>
      <WantedTranscript agentName={agentName} messages={messages} streaming={streaming} sending={sending} draft={draft} onDraft={onDraft} onSend={onSend} disabled={disabled} connLost={connLost} onRetry={onRetry} onVoice={() => setVoice(!voice)} />
    </div>
    {voice && <section ref={voicePanel} className="wanted-voice" aria-label="Live voice controls"><button onClick={() => setVoice(false)} aria-label="Close voice controls"><X /></button><CallPanel agentId={agentId} agentName={agentName} getToken={getToken} /></section>}
    <details className="wanted-brief"><summary>{brief?.role === "genuine" ? "Your private brief" : "Your mission"} · Raid controls</summary>
      {brief && <><p>{brief.role === "scammer" ? brief.mission : brief.need}</p><ul>{(brief.role === "scammer" ? brief.dossier : brief.details).map(item => <li key={item}>{item}</li>)}</ul></>}
      <button type="button" onClick={onEnd} disabled={!!result}>End raid</button>
    </details>
  </WantedShell>;
}
