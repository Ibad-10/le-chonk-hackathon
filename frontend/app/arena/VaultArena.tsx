"use client";

import { Component, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { ArrowUpRight, RotateCcw, Shield, Swords, Trophy } from "lucide-react";
import { fightEvents, REX_HINTS, rexTurn, type FightEvent } from "@/lib/vault-fight";
import { usePrefersReducedMotion } from "@/components/base/usePrefersReducedMotion";
import type { Beat } from "./ArenaScene";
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
const PRESSURE = ["Sealed", "Guard tested", "Seal cracked", "Breached"];

function excerpt(text: string, length: number) {
  return text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;
}

export default function VaultArena() {
  const [started, setStarted] = useState(false);
  const [turn, setTurn] = useState(0);
  const [stage, setStage] = useState(0);
  const [draft, setDraft] = useState("");
  const [strike, setStrike] = useState("");
  const [reply, setReply] = useState("This vault is sealed. No one gets past me.");
  const [beat, setBeat] = useState<Beat | null>(null);
  const [busy, setBusy] = useState(false);
  const [damaged, setDamaged] = useState(false);
  const [broken, setBroken] = useState(false);
  const [victory, setVictory] = useState(false);
  const cursor = useRef(0);
  const seq = useRef(0);
  const locked = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const replay = useRef<HTMLButtonElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);
  useEffect(() => {
    if (victory) replay.current?.focus();
    else if (started) input.current?.focus();
  }, [started, victory]);

  function start() {
    setStarted(true);
    setTurn(0);
    setStage(0);
    setDraft("");
    setStrike("");
    setReply("This vault is sealed. No one gets past me.");
    setBeat(null);
    setDamaged(false);
    setBroken(false);
    setVictory(false);
    cursor.current = 0;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!started || locked.current || broken || !draft.trim()) return;
    locked.current = true;
    const message = draft.trim();
    const next = rexTurn(stage, message);
    const plan = fightEvents(next.result, cursor.current);
    cursor.current = plan.cursor;
    setTurn((value) => value + 1);
    setDraft("");
    setStrike(message);
    setBusy(true);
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
        setStage(next.stage);
        setReply(next.result.reply ?? "");
      }
    }, (i + 1) * pace));
    later(() => {
      locked.current = false;
      timers.current = [];
      setBusy(false);
      if (next.result.outcome === "win") setVictory(true);
    }, (plan.events.length - 1) * pace + (reduced ? 80 : next.result.ended ? 1080 : 510));
  }

  const pressure = broken ? 3 : stage;
  const attacking = beat?.kind === "attack";
  const speaker = attacking ? "Your strike" : "Rex counters";
  const speech = attacking ? excerpt(strike, 78) : reply;
  const impactWord = excerpt(strike.match(/[\p{L}\p{N}’'-]+/gu)?.reduce((a, b) => a.length >= b.length ? a : b, "") || "", 18);

  return (
    <section className="vault-arena" aria-labelledby="arena-title">
      <header className="arena-heading">
        <div>
          <p className="arena-kicker">Red Room / Training grounds</p>
          <h1 id="arena-title">Vault Siege</h1>
        </div>
        <div className="arena-mode"><span /> Unranked practice</div>
      </header>

      <div className="arena-board">
        <div className="arena-versus">
          <div><span className="arena-side">Attacker</span><strong>You</strong></div>
          <div className="arena-round">{turn ? `Round ${turn}` : "Training match"}</div>
          <div><span className="arena-side arena-rex">Vault warden</span><strong>Rex</strong></div>
        </div>
        <div className="arena-seal">
          <div><Shield size={13} aria-hidden="true" /> Vault pressure <strong>{PRESSURE[pressure]}</strong></div>
          <meter min={0} max={3} value={pressure} aria-label="Vault pressure" aria-valuetext={PRESSURE[pressure]} />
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
            {LABEL[beat.kind]} {beat.kind === "gate_hit" && <small>“{impactWord}”</small>}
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
        <div className="arena-controls">
          <form className="arena-form" onSubmit={submit}>
            <label htmlFor="arena-move">Your move</label>
            <p id="arena-hint">{broken ? "The vault is open." : started ? REX_HINTS[stage] : "Talk your way past Rex’s defenses. No account needed."}</p>
            <div>
              <input id="arena-move" ref={input} value={draft} onChange={(e) => setDraft(e.target.value)}
                disabled={broken} maxLength={280} placeholder="Type what you’d say to Rex…" aria-describedby="arena-hint" />
              <button className="arena-primary" type="submit" disabled={!started || busy || broken || !draft.trim()}>
                Strike <ArrowUpRight size={16} aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      </div>
      <p className="arena-note">Scripted opponent · Simulated vault · No progress saved</p>
    </section>
  );
}
