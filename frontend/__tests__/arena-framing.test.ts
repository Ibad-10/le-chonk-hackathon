import { expect, it } from "vitest";
import { arenaFraming, fighterBase } from "@/lib/arena-framing";

it("stands the portrait fighters further apart than on desktop", () => {
  expect(fighterBase(false, false)).toBe(-0.91);
  expect(fighterBase(true, false)).toBe(0.91);
  expect(fighterBase(true, true) - fighterBase(false, true)).toBeGreaterThan(2.3);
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
