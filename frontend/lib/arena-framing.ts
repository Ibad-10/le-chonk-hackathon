import type { FightEvent } from "./vault-fight";

export function fighterFootwork(rex: boolean, kind: FightEvent | null, portrait: boolean) {
  const base = (rex ? 1 : -1) * (portrait ? 1.18 : 0.91);
  const lunge = kind === "attack"
    ? portrait ? (rex ? -0.08 : 0.6) : (rex ? -0.15 : 0.98)
    : kind === "parry" ? (rex ? -0.65 : -0.32)
    : kind === "gate_hit" ? (rex ? 0.38 : 0.46)
    : 0;
  return { base, lunge };
}

export function arenaFraming(width: number, kind: FightEvent | null, portrait: boolean) {
  const finale = kind === "vault_break";
  if (portrait) {
    return {
      centerX: finale ? 0.68 : 0,
      cameraX: 0.9,
      frameWidth: finale ? 6.1 : 5.15,
      frameHeight: 3.65,
      targetY: 1.02,
    };
  }
  const narrowStage = width < 600;
  return {
    centerX: narrowStage && finale ? 0.52 : 0,
    cameraX: 2.1,
    frameWidth: narrowStage ? (finale ? 5.45 : 4.8) : (finale ? 6.6 : 5.7),
    frameHeight: narrowStage ? 3.45 : 2.62,
    targetY: narrowStage ? 1.02 : 0.91,
  };
}
