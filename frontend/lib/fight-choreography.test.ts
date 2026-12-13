import { describe, expect, it } from "vitest";
import {
  GUARD, HIT_STOP, KICK_RANGE, MIN_SEPARATION, PUNCH_RANGE,
  choreoTime, exchange, guardIdle, sampleTrack, separation, trackEnd,
} from "./fight-choreography";
import type { FightEvent } from "./vault-fight";

const KINDS: FightEvent[] = ["attack", "parry", "gate_hit", "vault_break", "served", "timeout"];
const GAPS = { desktop: 1.82, portrait: 2.36 };

describe.each(Object.entries(GAPS))("%s choreography", (_, gap) => {
  for (const kind of KINDS) for (const variant of [0, 1]) {
    const move = exchange(kind, gap, variant);
    const end = Math.max(trackEnd(move.player), trackEnd(move.rex));

    it(`${kind} #${variant} never walks the fighters through each other`, () => {
      for (let t = 0; t <= end + 0.2; t += 0.01) expect(separation(move, gap, t)).toBeGreaterThanOrEqual(MIN_SEPARATION);
    });

    it(`${kind} #${variant} lands each strike in range, on a snap key, with a reaction`, () => {
      for (const contact of move.contacts) {
        const attacker = contact.target === "rex" ? move.player : move.rex;
        const target = contact.target === "rex" ? move.rex : move.player;
        expect(attacker.keys.some((key) => key.t === contact.t && key.ease === "snap")).toBe(true);
        expect(target.keys.some((key) => key.t >= contact.t && key.t - contact.t <= 0.05 && key.ease === "snap")).toBe(true);
        const range = (attacker.keys.find((key) => key.t === contact.t)?.pose["leg-right"]?.[0] ?? 0) < -50
          ? KICK_RANGE : PUNCH_RANGE;
        expect(Math.abs(separation(move, gap, contact.t) - range)).toBeLessThanOrEqual(0.12);
      }
    });

    it(`${kind} #${variant} returns to a still guard or holds its final pose`, () => {
      for (const track of [move.player, move.rex]) {
        if (track.after !== "guard") continue;
        const last = sampleTrack(track, trackEnd(track) + 1);
        expect(last).toMatchObject({ x: 0, y: 0, pose: GUARD });
      }
    });
  }
});

it("plays a real exchange for each landed move instead of a lone swing", () => {
  expect(exchange("attack", GAPS.desktop).contacts.map((c) => c.kind)).toEqual(["block", "block"]);
  expect(exchange("parry", GAPS.desktop).contacts.map((c) => [c.target, c.kind])).toEqual([["rex", "parry"], ["player", "hit"]]);
  expect(exchange("gate_hit", GAPS.desktop, 0).contacts[0]).toMatchObject({ target: "rex", kind: "heavy" });
  const ko = exchange("vault_break", GAPS.desktop);
  expect(sampleTrack(ko.rex, 5).fall).toBe(-90);
  expect(ko.rex.after).toBe("hold");
});

it("varies the landed hit between an uppercut and a spinning kick", () => {
  const uppercut = exchange("gate_hit", GAPS.desktop, 0);
  const spin = exchange("gate_hit", GAPS.desktop, 1);
  expect(Math.max(...uppercut.player.keys.map((key) => key.spin ?? 0))).toBe(0);
  expect(sampleTrack(spin.player, 0.2).spin).toBe(360);
});

it("spins the spinning kick one full turn forward without unwinding", () => {
  const { player } = exchange("gate_hit", GAPS.desktop, 1);
  const spins = Array.from({ length: 21 }, (_, i) => sampleTrack(player, i * 0.01).spin);
  spins.slice(1).forEach((spin, i) => expect(spin).toBeGreaterThanOrEqual(spins[i]));
});

it("freezes the clock on each contact for its hit-stop", () => {
  const { contacts } = exchange("attack", GAPS.desktop);
  const [first, second] = contacts;
  expect(choreoTime(first.t - 0.01, contacts)).toBeCloseTo(first.t - 0.01);
  expect(choreoTime(first.t + HIT_STOP.block / 2, contacts)).toBe(first.t);
  expect(choreoTime(second.t + HIT_STOP.block * 1.5, contacts)).toBe(second.t);
  expect(choreoTime(1, contacts)).toBeCloseTo(1 - 2 * HIT_STOP.block);
});

it("keeps the idle stance in guard without striking or lunging", () => {
  for (let t = 0; t < 4; t += 0.05) for (const rex of [false, true]) {
    const idle = guardIdle(t, rex);
    expect(Math.abs(idle.x)).toBeLessThan(0.05);
    expect(Math.abs(idle.pose["arm-right"][1] - GUARD["arm-right"][1])).toBeLessThanOrEqual(4);
    expect(Math.abs(idle.pose["arm-left"][1] - GUARD["arm-left"][1])).toBeLessThanOrEqual(4);
  }
});
