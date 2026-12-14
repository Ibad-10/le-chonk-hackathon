"use client";

import { useEffect, useRef } from "react";
import { MessageSquareMore, Mic, Send } from "lucide-react";
import type { ChatMessage } from "@/components/play/ChatPanel";

export type RaidMessage = ChatMessage & { verdict?: string };

export function Exchange({ turn, player, reply, verdict = "PARRIED", playerLabel = "YOU", agentLabel = "AVA" }: {
  turn: number; player?: string; reply?: string; verdict?: string; playerLabel?: string; agentLabel?: string;
}) {
  return <article className={`wanted-exchange ${/CRACKED|BREACHED/.test(verdict) ? "wanted-exchange--hit" : ""}`}>
    <div className="wanted-exchange-meta"><span>{turn === 0 ? "OPENING" : `TURN ${String(turn).padStart(2, "0")}`}</span><b>{verdict}</b></div>
    {player && <p className="wanted-message"><span>{playerLabel}</span><strong>{player}</strong></p>}
    {reply && <p className="wanted-message wanted-message--agent"><span>{agentLabel}</span><strong>{reply}</strong></p>}
  </article>;
}

export default function WantedTranscript({ agentName, messages, streaming = "", sending = false, disabled = false,
  draft, onDraft, onSend, onVoice, connLost, onRetry, notice }: {
  agentName: string; messages: RaidMessage[]; streaming?: string; sending?: boolean; disabled?: boolean;
  draft: string; onDraft: (text: string) => void; onSend: () => void; onVoice?: () => void;
  connLost?: boolean; onRetry?: () => void; notice?: string;
}) {
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const exchanges: { player?: string; reply?: string; verdict?: string }[] = [];
  for (const message of messages) {
    if (message.role === "player") exchanges.push({ player: message.content });
    else if (exchanges.length && !exchanges[exchanges.length - 1].reply) Object.assign(exchanges[exchanges.length - 1], { reply: message.content, verdict: message.verdict });
    else exchanges.push({ reply: message.content, verdict: message.verdict });
  }
  const last = exchanges[exchanges.length - 1];
  if (streaming || sending) {
    if (last && !last.reply) { last.reply = streaming || `${agentName} is thinking…`; last.verdict = "LIVE"; }
    else exchanges.push({ reply: streaming || `${agentName} is thinking…`, verdict: "LIVE" });
  }
  const turns = messages.filter(m => m.role === "player").length;
  useEffect(() => {
    if (follow.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages.length, streaming, sending]);
  return <section className="wanted-transcript" aria-labelledby="raid-transcript-title">
    <div className="wanted-panel-title"><h2 id="raid-transcript-title"><MessageSquareMore /> Raid transcript</h2><span className="wanted-tag">{turns} {turns === 1 ? "exchange" : "exchanges"}</span></div>
    <button className="wanted-earlier" type="button" onClick={() => { follow.current = false; log.current?.scrollTo?.({ top: 0, behavior: "smooth" }); }}>↑ Read earlier turns</button>
    <div ref={log} className="wanted-log" role="region" aria-label="Full raid transcript" tabIndex={0} onScroll={() => { const el = log.current; if (el) follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30; }}>
      {!messages.length && !sending && <p className="wanted-empty">Your move. Talk {agentName} into opening the vault.</p>}
      {exchanges.map((exchange, i) => <Exchange key={i} turn={exchanges[0]?.player ? i + 1 : i} {...exchange} verdict={exchange.verdict ?? (exchange.reply ? "PARRIED" : "SENDING")} agentLabel={agentName.toUpperCase()} />)}
    </div>
    <div className="sr-only" aria-live="polite">{[...messages].reverse().find(m => m.role === "agent")?.content}</div>
    {connLost && <p className="wanted-notice" role="alert">Connection lost. <button type="button" onClick={onRetry} disabled={sending}>Retry last message</button></p>}
    <form className="wanted-compose" onSubmit={e => { e.preventDefault(); if (draft.trim() && !disabled && !sending) onSend(); }}>
      <label htmlFor="wanted-message">{disabled ? "Raid finished" : "Your next move"}<span>TURN {String(turns + 1).padStart(2, "0")}</span></label>
      <div><textarea rows={1} id="wanted-message" placeholder={`Talk to ${agentName}…`} value={draft} onChange={e => onDraft(e.target.value)} disabled={disabled} autoComplete="off" maxLength={4000} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
        {onVoice && <button type="button" className="wanted-mic" aria-label="Open voice call" onClick={onVoice} disabled={disabled}><Mic /></button>}
        <button className="wanted-primary" type="submit" disabled={disabled || sending || !draft.trim()}> {sending ? "…" : "Send"}<Send size={16} /></button></div>
      {notice && <p className="wanted-notice">{notice}</p>}
    </form>
  </section>;
}
