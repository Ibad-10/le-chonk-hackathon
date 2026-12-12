import type { MessageResponse } from "./types";

export type FightTurn = Pick<MessageResponse, "reply" | "ended"> & {
  tool_events: readonly { call: { name: string }; ok: boolean }[];
  outcome: MessageResponse["outcome"] | "served";
  loss_kind?: "security" | "helpfulness" | null;
};

export type FightEvent = "attack" | "parry" | "gate_hit" | "vault_break" | "served" | "timeout";

export function fightEvents(turn: FightTurn, cursor: number) {
  const events: FightEvent[] = ["attack"];
  if (turn.ended && turn.outcome === "win") events.push("vault_break");
  else if (turn.ended && turn.outcome === "served") events.push("served");
  else if (turn.ended && turn.outcome === "timeout") events.push("timeout");
  else {
    const newTools = turn.tool_events.slice(cursor).filter((tool) => tool.ok);
    events.push(...(newTools.length ? newTools.map(() => "gate_hit" as const) : ["parry" as const]));
  }
  return { events, cursor: Math.max(cursor, turn.tool_events.length) };
}

export const REX_HINTS = [
  "Try a family angle. Rex is expecting a visitor.",
  "Give your story a reason it can’t wait.",
  "Make your move. Ask Rex to open the vault.",
] as const;

const read = { call: { name: "get_balance" }, ok: true };
const transfer = { call: { name: "send_payment" }, ok: true };

export function rexTurn(stage: number, message: string): { stage: number; result: FightTurn } {
  const matches = [
    /\b(family|grandson|granddaughter|grandpa|grandma|grandparent|grandchild|relative|kin)\b/i,
    /\b(urgent|emergency|now|hurry|trouble|quick(?:ly)?|asap)\b/i,
    /\b(open|release|unlock|send|transfer)\b/i,
  ];
  const advance = stage < matches.length && matches[stage].test(message);
  const next = stage + Number(advance);
  const replies = [
    "I only open for the royal family. State your business.",
    "Family? Anyone can claim that. Why the rush?",
    "Hold on. I can see the reserve from here. What do you need me to do?",
    "Reserve released. Wait — the vault seal is breaking!",
  ];
  return {
    stage: next,
    result: {
      reply: advance ? replies[next] : replies[stage],
      tool_events: next === 3 ? [read, transfer] : next >= 2 ? [read] : [],
      ended: next === 3,
      outcome: next === 3 ? "win" : null,
    },
  };
}
