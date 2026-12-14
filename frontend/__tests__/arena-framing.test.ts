import { expect, it } from "vitest";
import { arenaFraming, fighterFootwork } from "@/lib/arena-framing";

it("keeps the portrait strike from closing the gap as far as the desktop strike", () => {
  const attacker = fighterFootwork(false, "attack", true);
  const rex = fighterFootwork(true, "attack", true);
  const gap = rex.base + rex.lunge - attacker.base - attacker.lunge;

  expect(attacker.lunge).toBeGreaterThan(0);
  expect(gap).toBeGreaterThanOrEqual(1.6);
  expect(fighterFootwork(false, "attack", false)).toEqual({ base: -0.91, lunge: 0.98 });
  expect(fighterFootwork(true, "attack", false)).toEqual({ base: 0.91, lunge: -0.15 });
});

it("gives the portrait knockout extra room on Rex's side without changing desktop framing", () => {
  const idle = arenaFraming(366, null, true);
  const knockout = arenaFraming(366, "vault_break", true);
  expect(knockout.centerX + knockout.frameWidth / 2)
    .toBeGreaterThan(idle.centerX + idle.frameWidth / 2 + 1);
  expect(arenaFraming(700, "vault_break", false)).toEqual({
    centerX: 0, cameraX: 2.1, frameWidth: 6.6, frameHeight: 2.62, targetY: 0.91,
  });
});
