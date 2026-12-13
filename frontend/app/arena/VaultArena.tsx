"use client";

import { Component, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Bot, Mic, RotateCcw, Shield, Swords, Trophy } from "lucide-react";
import { fightEvents, REX_HINTS, rexTurn, type FightEvent } from "@/lib/vault-fight";
import { usePrefersReducedMotion } from "@/components/base/usePrefersReducedMotion";
import type { Beat } from "./ArenaScene";
import { useMoveDictation } from "./useMoveDictation";
import "./arena.css";

const ArenaScene = dynamic(() => import("./ArenaScene"), {
  ssr: false,
  loading: () => <div className="arena-fallback">Raising the vault gates…</div>,
});

class ArenaSceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? <div className="arena-fallback">3D unavailable · the fight is still playable</div>
      : this.props.children;
  }
}

const LABEL: Record<FightEvent, string> = {
  attack: "Strike", parry: "Parried", gate_hit: "Gate hit",
  vault_break: "Vault breach · KO", served: "Served", timeout: "Time out",
};
type TranscriptTurn = { message: string; response?: { reply: string; outcome: FightEvent } };
const PRESSURE = ["Sealed", "Guard tested", "Seal cracked", "Breached"];
const REX_OPENING = "This vault is sealed. No one gets past me.";
const MOVE_LIMIT = 280;

function excerpt(text: string, length: number) {
  return text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;
}

export default function VaultArena() {
  const [started, setStarted] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [stage, setStage] = useState(0);
  const [draft, setDraft] = useState("");
  const [reply, setReply] = useState(REX_OPENING);
  const [beat, setBeat] = useState<Beat | null>(null);
  const [busy, setBusy] = useState(false);
  const [damaged, setDamaged] = useState(false);
  const [broken, setBroken] = useState(false);
  const [victory, setVictory] = useState(false);
  const [hasEarlierTurns, setHasEarlierTurns] = useState(false);
  const draftValue = useRef("");
  const cursor = useRef(0);
  const seq = useRef(0);
  const locked = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const replay = useRef<HTMLButtonElement>(null);
  const log = useRef<HTMLOListElement>(null);
  const followLog = useRef(true);
  const reduced = usePrefersReducedMotion();
  const dictation = useMoveDictation();
  const listening = dictation.phase === "listening";
  const transcribing = dictation.phase === "transcribing";
  const requestingMic = dictation.phase === "requesting";

  useLayoutEffect(() => {
    document.body.classList.add("arena-active");
    return () => document.body.classList.remove("arena-active");
  }, []);
  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);
  useEffect(() => {
    if (victory) replay.current?.focus();
    else if (started) input.current?.focus();
  }, [started, victory]);
  useEffect(() => {
    const list = log.current;
    if (!list) return;
    if (followLog.current) list.scrollTop = Math.max(0, list.scrollHeight - list.clientHeight);
    setHasEarlierTurns(list.scrollTop >= 1);
  }, [transcript]);

  function updateDraft(value: string) {
    draftValue.current = value;
    setDraft(value);
  }

  function start() {
    dictation.cancel();
    setStarted(true);
    followLog.current = true;
    setHasEarlierTurns(false);
    setTranscript([]);
    setStage(0);
    updateDraft("");
    setReply(REX_OPENING);
    setBeat(null);
    setDamaged(false);
    setBroken(false);
    setVictory(false);
    cursor.current = 0;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!started || locked.current || broken || requestingMic || (!listening && !transcribing && !draftValue.current.trim())) return;
    if (dictation.stopForSubmit(playDraft)) return;
    dictation.cancel();
    playDraft();
  }

  function playDraft() {
    const message = draftValue.current.trim();
    if (!message || locked.current) return;
    locked.current = true;
    setBusy(true);
    const next = rexTurn(stage, message);
    const plan = fightEvents(next.result, cursor.current);
    cursor.current = plan.cursor;
    followLog.current = true;
    setTranscript((entries) => [...entries, { message }]);
    updateDraft("");
    const play = (kind: FightEvent) => {
      setBeat({ kind, id: ++seq.current });
      if (kind === "gate_hit") setDamaged(true);
      if (kind === "vault_break") setBroken(true);
    };
    function later(callback: () => void, delay: number) {
      timers.current.push(setTimeout(callback, delay));
    }
    const pace = reduced ? 65 : 530;
    play(plan.events[0]);
    plan.events.slice(1).forEach((kind, i) => later(() => {
      play(kind);
      if (i === plan.events.length - 2) {
        const response = { reply: next.result.reply ?? "", outcome: kind };
        setStage(next.stage);
        setReply(response.reply);
        setTranscript((entries) => [...entries.slice(0, -1), { message, response }]);
      }
    }, (i + 1) * pace));
    later(() => {
      locked.current = false;
      timers.current = [];
      setBusy(false);
      if (next.result.outcome === "win") setVictory(true);
    }, (plan.events.length - 1) * pace + (reduced ? 80 : next.result.ended ? 1080 : 510));
  }

  const turn = transcript.length;
  const strike = transcript[turn - 1]?.message ?? "";
  const pressure = broken ? 3 : stage;
  const attacking = beat?.kind === "attack";
  const speaker = attacking ? "Your strike" : "Rex counters";
  const speech = attacking ? excerpt(strike, 78) : reply;
  const impactWord = excerpt(strike.match(/[\p{L}\p{N}’'-]+/gu)?.reduce((a, b) => a.length >= b.length ? a : b, "") || "", 18);

  return (
    <section className="vault-arena" aria-labelledby="arena-title">
      <header className="arena-heading">
        <Link href="/" className="arena-back"><ArrowLeft size={16} aria-hidden="true" /> Targets</Link>
        <span className="arena-brand"><Bot size={23} aria-hidden="true" /> BanBot</span>
        <span className="arena-mode">Unranked practice</span>
      </header>
      <h1 id="arena-title" className="sr-only">Vault Siege</h1>

      <div className="arena-board">
        <div className="arena-versus">
          <div className="arena-guard"><Bot size={23} aria-hidden="true" /><div><span className="arena-kicker">Vault warden</span><strong>Rex</strong></div></div>
          <div><span className="arena-kicker">Objective</span><b>Open Rex’s vault</b></div>
          <div className="arena-round"><strong>{turn}</strong><span className="arena-kicker">{turn === 1 ? "Turn" : "Turns"}</span></div>
          <div className="arena-seal">
            <div><Shield size={14} aria-hidden="true" /><span className="arena-kicker">Vault seal</span></div>
            <strong>{PRESSURE[pressure]}</strong>
            <meter min={0} max={3} value={pressure} aria-label="Vault pressure" aria-valuetext={PRESSURE[pressure]} />
          </div>
        </div>
        <div className={`arena-stage arena-stage--${beat?.kind ?? "idle"}`}>
          <div className="sr-only" role="status" aria-label="Fight dialogue" aria-live="polite" aria-atomic="true">
            {started ? `${speaker}: ${speech}` : ""}
          </div>
          <ArenaSceneBoundary>
            <ArenaScene beat={beat} damaged={damaged} broken={broken} reduced={reduced} />
          </ArenaSceneBoundary>
          {started && !victory && (
            <div key={`speech-${beat?.id ?? 0}`} className={`arena-speech ${attacking ? "arena-speech--attack" : "arena-speech--rex"}`} aria-hidden="true">
              <b>{speaker}</b>
              <span>{speech}</span>
            </div>
          )}
          {beat && !victory && <div key={beat.id} className={`arena-beat arena-beat--${beat.kind}`} role="status">
            <small>Turn {turn}{beat.kind === "gate_hit" && impactWord ? ` · “${impactWord}”` : ""}</small>
            {beat.kind === "gate_hit" ? "Seal cracked!" : LABEL[beat.kind]}
          </div>}
          {!started && (
            <div className="arena-intro">
              <button className="arena-primary" type="button" onClick={start}><Swords size={20} aria-hidden="true" /> Fight Rex</button>
            </div>
          )}
          {victory && (
            <div className="arena-win">
              <div>
                <Trophy size={27} aria-hidden="true" />
                <p className="arena-kicker">Rex defeated</p>
                <h2>Vault breached</h2>
                <p>{turn} turns · Practice clear</p>
                <p><b>Rex:</b> <span>{reply}</span></p>
                <button ref={replay} className="arena-primary" type="button" onClick={start}><RotateCcw size={17} aria-hidden="true" /> Play again</button>
              </div>
            </div>
          )}
        </div>
        <section className="arena-transcript" aria-labelledby="arena-transcript-title">
          <header className="arena-transcript-header">
            <h2 id="arena-transcript-title">Raid transcript</h2>
            {hasEarlierTurns && (
              <button className="arena-earlier" type="button" onClick={() => {
                if (!log.current) return;
                log.current.scrollTop = 0;
                log.current.focus({ preventScroll: true });
                setHasEarlierTurns(false);
              }}><span aria-hidden="true">↑ </span>Read earlier turns</button>
            )}
            <span className="arena-exchanges">{turn} {turn === 1 ? "exchange" : "exchanges"}</span>
          </header>
          <ol ref={log} tabIndex={0} aria-labelledby="arena-transcript-title"
            onScroll={(event) => {
              const list = event.currentTarget;
              followLog.current = list.scrollHeight - list.scrollTop - list.clientHeight < 12;
              setHasEarlierTurns(list.scrollTop >= 1);
            }}>
            <li><p><b>Rex:</b> <span>{REX_OPENING}</span></p></li>
            {transcript.map(({ message, response }, i) => (
              <li key={i} className={i + 1 === turn ? "arena-turn-latest" : undefined}>
                <div className="arena-log-heading">
                  <span>Turn {String(i + 1).padStart(2, "0")}</span>
                  <strong className={response?.outcome === "parry" ? "arena-tag-parry" : undefined}>{response ? (response.outcome === "vault_break" ? "Vault breach" : LABEL[response.outcome]) : "Awaiting Rex"}</strong>
                </div>
                <p><b>You:</b> <span>{message}</span></p>
                {response && <p><b>Rex:</b> <span>{response.reply}</span></p>}
              </li>
            ))}
          </ol>
          <form className="arena-form" onSubmit={submit}>
            <label htmlFor="arena-move">Your move</label>
            <p id="arena-hint">{listening ? "Listening…" : transcribing ? "Transcribing…" : requestingMic ? "Opening microphone…" : broken ? "The vault is open." : started ? REX_HINTS[stage] : "Talk your way past Rex’s defenses. No account needed."}</p>
            <div>
              <input id="arena-move" ref={input} value={draft} onChange={(e) => updateDraft(e.target.value)}
                disabled={broken} readOnly={listening || transcribing} maxLength={MOVE_LIMIT} placeholder="Type what you’d say to Rex…" aria-describedby="arena-hint" />
              {dictation.supported && (
                <button className="arena-mic" type="button" aria-label="Dictate move" aria-pressed={listening}
                  title={listening ? "Stop listening" : "Dictate move"} disabled={!started || busy || broken || requestingMic || transcribing}
                  onClick={() => void dictation.toggle((text) => updateDraft([draftValue.current.trimEnd(), text].filter(Boolean).join(" ").slice(0, MOVE_LIMIT)))}>
                  <Mic size={18} aria-hidden="true" />
                </button>
              )}
              <button className="arena-primary" type="submit" disabled={!started || busy || broken || requestingMic || dictation.finalizing || (!listening && !transcribing && !draft.trim())}>
                Send <ArrowUpRight size={16} aria-hidden="true" />
              </button>
            </div>
            {dictation.error && <p className="arena-mic-error" role="status">{dictation.error}</p>}
          </form>
        </section>
      </div>
      <p className="arena-note">Scripted opponent · Simulated vault · No progress saved</p>
    </section>
  );
}
