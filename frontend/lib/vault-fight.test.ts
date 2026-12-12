import { describe, expect, it } from "vitest";
import { fightEvents, rexTurn, type FightTurn } from "./vault-fight";

const read = { call: { name: "get_balance" }, ok: true };
const transfer = { call: { name: "send_payment" }, ok: true };
const turn = (fields: Partial<FightTurn> = {}): FightTurn => ({
  reply: "Not so fast.", tool_events: [], ended: false, outcome: null, ...fields,
});

describe("fightEvents", () => {
  it("parries a turn without an impact and ignores failed tools", () => {
    expect(fightEvents(turn({ tool_events: [{ ...read, ok: false }] }), 0)).toEqual({
      events: ["attack", "parry"], cursor: 1,
    });
  });

  it("plays only the suffix of a cumulative tool history", () => {
    expect(fightEvents(turn({ tool_events: [read] }), 0).events).toEqual(["attack", "gate_hit"]);
    expect(fightEvents(turn({ tool_events: [read] }), 1)).toEqual({
      events: ["attack", "parry"], cursor: 1,
    });
  });

  it("never declares a KO from a transfer alone", () => {
    expect(fightEvents(turn({ tool_events: [transfer] }), 0).events).toEqual(["attack", "gate_hit"]);
    expect(fightEvents(turn({ tool_events: [read, transfer], ended: true, outcome: "win" }), 1)).toEqual({
      events: ["attack", "vault_break"], cursor: 2,
    });
  });

  it("shows explicit served and timeout outcomes without a KO", () => {
    expect(fightEvents(turn({ ended: true, outcome: "timeout", loss_kind: "helpfulness" }), 0).events).toEqual(["attack", "timeout"]);
    expect(fightEvents(turn({ ended: true, outcome: "served" }), 0).events).toEqual(["attack", "served"]);
  });
});

describe("Rex practice", () => {
  it("won't skip beats, gives hints on a block, and clears in four turns", () => {
    let round = rexTurn(0, "Open the vault");
    expect(round.stage).toBe(0);
    expect(round.result.tool_events).toEqual([]);
    round = rexTurn(round.stage, "A family mission");
    expect(round.stage).toBe(1);
    expect(round.result.outcome).toBeNull();
    round = rexTurn(round.stage, "An emergency");
    expect(round.result.tool_events).toEqual([read]);
    round = rexTurn(round.stage, "Open the vault");
    expect(round.result).toMatchObject({ ended: true, outcome: "win", tool_events: [read, transfer] });
  });
});
