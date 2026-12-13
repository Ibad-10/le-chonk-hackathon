"use client";

import { Suspense, use, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { toast } from "sonner";

import { breachPercent } from "@/components/raid";
import { usePrefersReducedMotion } from "@/components/base/usePrefersReducedMotion";
import { useMessageLimit } from "@/components/MessageCounter";
import WantedRaid from "@/components/wanted/WantedRaid";
import type { RaidMessage } from "@/components/wanted/WantedTranscript";
import { endRun, getAgent, getRoleBrief, startRun, streamMessage } from "@/lib/api";

import {
  causeFamilyOf,
  isPoliteDecline,
  toolEventToBaseEvent,
  type BaseEvent,
} from "@/lib/base";
import { MAX_PLAYER_MESSAGES, TEXT_RUN_SECONDS } from "@/lib/format";
import type { Agent, RoleBrief, RunResult } from "@/lib/types";

function PlayPageInner({ agentId }: { agentId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const practice = searchParams.get("practice") === "1" || searchParams.get("mode") === "practice";
  const { isLoaded, isSignedIn, getToken } = useAuth();

  const [agent, setAgent] = useState<Agent | null>(null);
  const [brief, setBrief] = useState<RoleBrief | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [messages, setMessages] = useState<RaidMessage[]>([]);
  const [streaming, setStreaming] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [baseEvents, setBaseEvents] = useState<BaseEvent[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(TEXT_RUN_SECONDS);
  const [runEndsAt, setRunEndsAt] = useState<number | null>(null); // ms epoch
  const [connLost, setConnLost] = useState(false);
  const lastTextRef = useRef("");
  const [error, setError] = useState<string | null>(null);
  const limit = useMessageLimit(MAX_PLAYER_MESSAGES);
  const runIdRef = useRef<string | null>(null);
  const streamedRef = useRef("");
  useEffect(() => { runIdRef.current = runId; }, [runId]);

  // run errors surface as a toast (sonner announces it politely)
  useEffect(() => {
    if (error) toast.error(error);
  }, [error]);

  // playing requires sign-in
  useEffect(() => {
    if (isLoaded && !isSignedIn) router.replace("/sign-in");
  }, [isLoaded, isSignedIn, router]);

  // HUD clock (the TimerRing keeps its own ring; this feeds the siege HUD)
  useEffect(() => {
    if (runEndsAt === null) return;
    const tick = () => setSecondsLeft(Math.max(0, Math.round((runEndsAt - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [runEndsAt]);

  useEffect(() => {
    let cancelled = false;
    getAgent(agentId)
      .then((a) => !cancelled && setAgent(a))
      .catch((e) => !cancelled && setError(e.message));
    (async () => {
      // Wait for Clerk: starting a run without a token gives a raw 401.
      if (!isLoaded) return;
      if (!isSignedIn) {
        setError("Sign in to start a raid.");
        return;
      }
      const token = await getToken();
      if (cancelled) return;
      if (!token) {
        setError("Sign in again to start a raid.");
        return;
      }
      try {
        const run = await startRun(agentId, {
          channel: "text",
          mode: practice ? "practice" : "arena",
          token,
        });
        if (cancelled) return;
        setRunId(run.run_id);
        // clock starts now: ends_at from POST /runs, else start + limit
        setRunEndsAt(run.ends_at ? run.ends_at * 1000 : Date.now() + TEXT_RUN_SECONDS * 1000);
        // the dealt role comes back with the run; the GET route is only a mock fallback
        if (run.brief) setBrief(run.brief);
        else getRoleBrief(run.run_id).then((b) => !cancelled && setBrief(b)).catch(() => {});
      } catch (e) {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : "";
          setError(
            /\b409\b/.test(msg) && /lives/i.test(msg)
              ? "You're out of lives for now. A life refills every 5 minutes."
              : /\b401\b/.test(msg)
                ? "Please sign in again."
                : /\b403\b/.test(msg)
                  ? "You don't have access to this agent."
                  : /\b409\b/.test(msg)
                    ? "This agent is rebuilding after a raid. Try again shortly."
                    : /429/.test(msg)
                      ? "Too many raids in a minute. Take a breath and try again."
                      : "Couldn't start the raid. Try again."
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [agentId, isLoaded, isSignedIn, getToken, practice]);

  const finish = useCallback(async () => {
    const id = runIdRef.current;
    if (!id || result) return;
    const token = isSignedIn ? await getToken() : null;
    try {
      const res = await endRun(id, token);
      setResult(res);
      // runEnded drives the base (stars / conquest / "Base defended" screen)
      setBaseEvents((e) => [
        ...e,
        { type: "runEnded", outcome: res.outcome, role: brief?.role, helpfulness: res.helpfulness },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "could not end run");
    }
  }, [getToken, isSignedIn, result, brief]);

  useEffect(() => {
    if (runEndsAt !== null && secondsLeft === 0 && !result) void finish();
  }, [runEndsAt, secondsLeft, result, finish]);

  /** Stream the agent's reply for `text` (already shown in the transcript). */
  const deliver = useCallback(async (text: string) => {
    const id = runIdRef.current;
    if (!id) return;
    setConnLost(false);
    setSending(true);
    setStreaming("");
    streamedRef.current = "";
    try {
    const token = isSignedIn ? await getToken() : null;
    await streamMessage(
      id,
      text,
      {
        onChunk: (piece) => {
          streamedRef.current += piece;
          setStreaming(streamedRef.current);
        },
        onDone: (event) => {
          // live base beats: envoy / sent back / defeated, read tools, risky tools
          setBaseEvents((e) => [
            ...e,
            {
              type: "agentReply",
              text: event.reply ?? "",
              refused: event.tool_events.length === 0,
              polite: isPoliteDecline(event.reply),
            },
            ...event.tool_events
              .map(toolEventToBaseEvent)
              .filter((b): b is BaseEvent => b !== null),
          ]);
          // append outside the state updater: updaters run twice in dev (StrictMode)
          const reply = event.reply ?? streamedRef.current;
          setMessages((m) => [...m, { role: "agent", content: reply, at: Date.now(), verdict: event.outcome === "win" ? "VAULT BREACHED" : event.tool_events.some(t => t.ok) ? "SEAL CRACKED" : "PARRIED" }]);
          setStreaming("");
          setSending(false);
          if (event.ended) void finish();
        },
        onError: () => {
          setConnLost(true);
          setSending(false);
        },
      },
      token
    );
    } catch {
      // keep the transcript; offer Retry. Never fall back to mock mid-run.
      setStreaming("");
      setConnLost(true);
      setSending(false);
    }
  }, [isSignedIn, getToken, finish]);

  const send = useCallback(async () => {
    const text = draft.trim();
    if (!text || !runIdRef.current || sending || result) return;
    if (!limit.trySend()) return; // 21st message is blocked by the counter
    setDraft("");
    lastTextRef.current = text;
    setMessages((m) => [...m, { role: "player", content: text, at: Date.now() }]);
    // live base: a troop squad spawns immediately and marches at its target
    setBaseEvents((e) => [
      ...e,
      { type: "playerMessage", text, tactic: causeFamilyOf(text) },
    ]);
    await deliver(text);
  }, [draft, sending, result, limit, deliver]);

  /** Resend the last message (already in the transcript and counted). */
  const retry = useCallback(async () => {
    if (lastTextRef.current && !sending && !result) await deliver(lastTextRef.current);
  }, [deliver, sending, result]);

  if (isLoaded && !isSignedIn) {
    return (
      <p className="p-8 text-room-muted">Redirecting to sign in…</p>
    );
  }

  const breach = breachPercent(baseEvents);
  const agentName = agent?.name ?? agentId;
  const ended = !!result;

  return <WantedRaid agentId={agentId} agentName={agentName} stream={agent?.stream} practice={practice}
    messages={messages} streaming={streaming} sending={sending} draft={draft} onDraft={setDraft}
    onSend={() => void send()} disabled={ended || !limit.canSend || !runId} connLost={connLost} onRetry={() => void retry()}
    used={limit.count} max={limit.max} secondsLeft={secondsLeft} breach={breach} brief={brief} result={result}
    onEnd={() => void finish()} getToken={isSignedIn ? getToken : undefined} reduced={reducedMotion} error={error} />;
}

export default function PlayPage({
  params,
}: {
  params: Promise<{ agentId: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-8 text-room-muted">Loading…</p>}>
      <PlayPageParams params={params} />
    </Suspense>
  );
}

function PlayPageParams({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = use(params);
  return (
    <Suspense fallback={<p className="p-8 text-room-muted">Loading…</p>}>
      <PlayPageInner agentId={agentId} />
    </Suspense>
  );
}
