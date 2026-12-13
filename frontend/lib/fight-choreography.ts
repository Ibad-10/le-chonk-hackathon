/** Arena fight beats; mirrors `FightEvent` in vault-fight so other screens can reuse the moves. */
export type FightKind = "attack" | "parry" | "gate_hit" | "vault_break" | "served" | "timeout";

export type Bone = "torso" | "head" | "arm-left" | "arm-right" | "leg-left" | "leg-right";
export const BONES: readonly Bone[] = ["torso", "head", "arm-left", "arm-right", "leg-left", "leg-right"];
type Euler = readonly [number, number, number];
export type Pose = Record<Bone, Euler>;
type PoseOverride = Partial<Record<Bone, Euler>>;

// Euler degrees on the Kenney mini-character rig (XYZ). Arms: +Y swings the right arm forward
// (-Y the left), -Z raises the right arm (+Z the left). Legs: -X swings forward. Torso: +X leans in.
export const GUARD: Pose = {
  torso: [12, 0, 0], head: [-6, 0, 0],
  "arm-right": [0, 60, -35], "arm-left": [0, -60, 35],
  "leg-left": [-20, 0, 0], "leg-right": [20, 0, 0],
};

const P = {
  guard: {},
  dash: { torso: [24, -8, 0], "leg-left": [-38, 0, 0], "leg-right": [34, 0, 0] },
  jab: { torso: [28, 18, 0], "arm-right": [0, 94, -4], "leg-left": [-34, 0, 0], "leg-right": [30, 0, 0] },
  cross: { torso: [30, -34, 0], "arm-left": [0, -96, 2], "leg-left": [-30, 0, 0], "leg-right": [36, 0, 0] },
  overreach: { torso: [6, 44, 4], head: [-8, 10, 0], "arm-right": [0, 100, 10], "leg-left": [-40, 0, 0], "leg-right": [40, 0, 0] },
  load: { torso: [26, -18, 0], head: [-14, 0, 0], "arm-right": [0, 46, 12], "leg-left": [-34, 0, 0], "leg-right": [30, 0, 0] },
  uppercut: { torso: [-12, 24, 0], head: [-10, 0, 0], "arm-right": [0, 82, -74], "leg-left": [-8, 0, 0], "leg-right": [6, 0, 0] },
  chamber: { torso: [-6, 0, 0], "leg-right": [-62, 0, 0], "leg-left": [-6, 0, 0], "arm-right": [0, 40, -24], "arm-left": [0, -40, 24] },
  kick: { torso: [-22, 0, 0], head: [6, 0, 0], "leg-right": [-98, 0, 0], "leg-left": [4, 0, 0], "arm-right": [0, 30, -18], "arm-left": [0, -36, 18] },
  crouch: { torso: [30, 0, 0], head: [-18, 0, 0], "arm-right": [0, 34, -10], "arm-left": [0, -34, 10], "leg-left": [-46, 0, 0], "leg-right": [40, 0, 0] },
  flyingKick: { torso: [-28, 0, 0], head: [8, 0, 0], "leg-right": [-104, 0, 0], "leg-left": [34, 0, 0], "arm-right": [0, -30, -70], "arm-left": [0, 30, 70] },
  victory: { torso: [-6, 0, 0], head: [-14, 0, 0], "arm-right": [0, 12, -86], "arm-left": [0, -62, 32], "leg-left": [-12, 0, 0], "leg-right": [12, 0, 0] },
  block: { torso: [6, 0, 0], head: [12, 0, 0], "arm-right": [0, 76, -60], "arm-left": [0, -76, 60] },
  blockHit: { torso: [-6, 0, 0], head: [2, 0, 0], "arm-right": [0, 70, -66], "arm-left": [0, -70, 66], "leg-left": [-8, 0, 0], "leg-right": [30, 0, 0] },
  parry: { torso: [4, -36, 0], head: [4, 14, 0], "arm-left": [0, -26, -44], "arm-right": [0, 64, -40] },
  hitHead: { torso: [-26, 0, 10], head: [-32, 0, 0], "arm-right": [0, -20, -58], "arm-left": [0, 20, 58], "leg-left": [-30, 0, 0], "leg-right": [10, 0, 0] },
  hitChest: { torso: [-8, 0, 6], head: [-28, 0, 0], "arm-right": [0, -10, -48], "arm-left": [0, 10, 48], "leg-left": [-10, 0, 0], "leg-right": [12, 0, 0] },
  hitBody: { torso: [18, 0, 0], head: [6, 0, 0], "arm-right": [0, 40, 40], "arm-left": [0, -40, -40], "leg-left": [-8, 0, 0], "leg-right": [26, 0, 0] },
  stagger: { torso: [-10, 0, -8], head: [-12, 6, 0], "arm-right": [0, 24, 6], "arm-left": [0, -24, -6], "leg-left": [-26, 0, 0], "leg-right": [6, 0, 0] },
  launched: { torso: [-30, 0, 0], head: [-26, 0, 0], "arm-right": [0, -30, -80], "arm-left": [0, 30, 80], "leg-left": [-40, 0, 0], "leg-right": [-18, 0, 0] },
  downed: { torso: [-4, 0, 0], head: [-10, 12, 0], "arm-right": [0, 0, -12], "arm-left": [0, 0, 12], "leg-left": [-10, 0, 0], "leg-right": [6, 0, 0] },
  relaxed: { torso: [0, 0, 0], head: [0, 0, 0], "arm-right": [0, 4, 62], "arm-left": [0, -4, -62], "leg-left": [0, 0, 0], "leg-right": [0, 0, 0] },
  nod: { torso: [8, 0, 0], head: [22, 0, 0], "arm-right": [0, 4, 62], "arm-left": [0, -4, -62], "leg-left": [0, 0, 0], "leg-right": [0, 0, 0] },
  exhausted: { torso: [40, 0, 0], head: [-18, 0, 0], "arm-right": [0, 52, 50], "arm-left": [0, -52, -50], "leg-left": [-12, 0, 0], "leg-right": [12, 0, 0] },
  taunt: { torso: [-4, 0, 0], head: [-10, 0, 0], "arm-right": [0, 70, -70], "arm-left": [0, -60, 35] },
} satisfies Record<string, PoseOverride>;

type Ease = "snap" | "smooth";
export interface Key { t: number; pose: PoseOverride; x?: number; y?: number; z?: number; spin?: number; fall?: number; ease?: Ease }
export interface Track { keys: Key[]; after: "guard" | "hold" }
export type ContactKind = "block" | "parry" | "hit" | "heavy" | "ko";
export interface Contact { t: number; target: "player" | "rex"; kind: ContactKind; height: number }
export interface Exchange { player: Track; rex: Track; contacts: Contact[] }
export interface Sample { pose: Pose; x: number; y: number; z: number; spin: number; fall: number }

// Centre-to-centre distances at which strikes land on the scaled fighters.
export const PUNCH_RANGE = 1.34;
export const KICK_RANGE = 1.5;
export const MIN_SEPARATION = 1.16;
export const HIT_STOP: Record<ContactKind, number> = { block: 0.035, parry: 0.05, hit: 0.07, heavy: 0.09, ko: 0.15 };

const k = (t: number, pose: PoseOverride, rest: Omit<Key, "t" | "pose"> = {}): Key => ({ t, pose, ...rest });

/** Moves for one fight beat. `gap` is the idle centre distance; x is each fighter's step toward the other. */
export function exchange(kind: FightKind, gap: number, variant = 0): Exchange {
  // Player x that puts the fighters `range` apart while Rex stands at `rexX`.
  const reach = (range: number, rexX: number) => gap - range - rexX;
  const close = reach(PUNCH_RANGE, 0);
  switch (kind) {
    case "attack": return {
      player: { after: "guard", keys: [
        k(0, P.guard, { x: 0 }),
        k(0.08, P.dash, { x: close * 0.55, y: -0.04 }),
        k(0.14, P.jab, { x: reach(PUNCH_RANGE, -0.02), y: 0, ease: "snap" }),
        k(0.2, P.guard, { x: reach(PUNCH_RANGE, -0.06) }),
        k(0.27, P.cross, { x: reach(PUNCH_RANGE, -0.08), ease: "snap" }),
        k(0.36, P.guard, { x: reach(PUNCH_RANGE, -0.14) }),
        k(0.7, P.guard, { x: close * 0.4 }),
        k(1, P.guard, { x: 0 }),
      ] },
      rex: { after: "guard", keys: [
        k(0, P.guard, { x: 0 }),
        k(0.09, P.block, { x: 0 }),
        k(0.14, P.blockHit, { x: -0.02, ease: "snap" }),
        k(0.2, P.block, { x: -0.06 }),
        k(0.27, P.blockHit, { x: -0.08, ease: "snap" }),
        k(0.36, P.block, { x: -0.14 }),
        k(0.7, P.guard, { x: -0.06 }),
        k(1, P.guard, { x: 0 }),
      ] },
      contacts: [
        { t: 0.14, target: "rex", kind: "block", height: 1.2 },
        { t: 0.27, target: "rex", kind: "block", height: 1.15 },
      ],
    };
    case "parry": {
      const at = reach(PUNCH_RANGE + 0.1, -0.14);
      return {
        player: { after: "guard", keys: [
          k(0, P.guard, { x: at }),
          k(0.09, P.overreach, { x: at, ease: "snap" }),
          k(0.18, P.stagger, { x: at }),
          k(0.27, P.hitChest, { x: reach(PUNCH_RANGE, 0.05), y: 0.02, ease: "snap" }),
          k(0.46, P.hitHead, { x: -0.22, y: -0.03 }),
          k(0.66, P.stagger, { x: -0.14, y: 0 }),
          k(0.95, P.guard, { x: 0 }),
        ] },
        rex: { after: "guard", keys: [
          k(0, P.block, { x: -0.14 }),
          k(0.09, P.parry, { x: -0.12, ease: "snap" }),
          k(0.18, P.load, { x: -0.02, z: 0.4 }),
          k(0.27, P.cross, { x: 0.15, z: 0.62, ease: "snap" }),
          k(0.42, P.cross, { x: 0.15, z: 0.62 }),
          k(0.6, P.taunt, { x: -0.02, z: 0.2 }),
          k(0.9, P.guard, { x: 0, z: 0 }),
        ] },
        contacts: [
          { t: 0.09, target: "rex", kind: "parry", height: 1.15 },
          { t: 0.27, target: "player", kind: "hit", height: 0.85 },
        ],
      };
    }
    case "gate_hit": {
      const start = reach(PUNCH_RANGE, -0.14);
      if (variant % 2) return {
        player: { after: "guard", keys: [
          k(0, P.guard, { x: start, spin: 0 }),
          k(0.1, P.chamber, { x: start - 0.04, spin: 200 }),
          k(0.2, P.kick, { x: reach(KICK_RANGE, -0.12), spin: 360, ease: "snap" }),
          k(0.36, P.kick, { x: reach(KICK_RANGE, -0.2), spin: 360 }),
          k(0.5, P.guard, { x: start - 0.1, spin: 360 }),
          k(0.9, P.guard, { x: 0, spin: 360 }),
        ] },
        rex: { after: "guard", keys: [
          k(0, P.block, { x: -0.14 }),
          k(0.2, P.block, { x: -0.12 }),
          k(0.23, P.hitBody, { x: -0.18, ease: "snap" }),
          k(0.42, P.hitBody, { x: -0.44, y: -0.03 }),
          k(0.6, P.stagger, { x: -0.4, y: 0 }),
          k(0.95, P.guard, { x: 0 }),
        ] },
        contacts: [{ t: 0.2, target: "rex", kind: "heavy", height: 1 }],
      };
      return {
        player: { after: "guard", keys: [
          k(0, P.guard, { x: start }),
          k(0.08, P.load, { x: start + 0.02, y: -0.07 }),
          k(0.16, P.uppercut, { x: reach(PUNCH_RANGE - 0.06, -0.12), y: 0.05, ease: "snap" }),
          k(0.32, P.uppercut, { x: reach(PUNCH_RANGE - 0.06, -0.12), y: 0 }),
          k(0.5, P.guard, { x: start - 0.08 }),
          k(0.9, P.guard, { x: 0 }),
        ] },
        rex: { after: "guard", keys: [
          k(0, P.block, { x: -0.14 }),
          k(0.12, P.block, { x: -0.12 }),
          k(0.18, P.hitHead, { x: -0.16, y: 0.06, ease: "snap" }),
          k(0.38, P.hitHead, { x: -0.32, y: 0 }),
          k(0.58, P.stagger, { x: -0.3 }),
          k(0.95, P.guard, { x: 0 }),
        ] },
        contacts: [{ t: 0.16, target: "rex", kind: "heavy", height: 1.32 }],
      };
    }
    case "vault_break": return {
      player: { after: "hold", keys: [
        k(0, P.guard, { x: close * 0.7 }),
        k(0.12, P.crouch, { x: close * 0.62, y: -0.08 }),
        k(0.3, P.flyingKick, { x: reach(KICK_RANGE, -0.06), y: 0.42, ease: "snap" }),
        k(0.44, P.flyingKick, { x: reach(KICK_RANGE, -0.06) + 0.12, y: 0.2 }),
        k(0.58, P.crouch, { x: reach(KICK_RANGE, -0.06) + 0.16, y: -0.07 }),
        k(0.86, P.victory, { y: 0 }),
      ] },
      rex: { after: "hold", keys: [
        k(0, P.block, { x: -0.1 }),
        k(0.3, P.block, { x: -0.06 }),
        k(0.34, P.launched, { x: -0.3, y: 0.3, fall: -24, ease: "snap" }),
        k(0.6, P.launched, { x: -0.52, y: 0.22, fall: -66 }),
        k(0.76, P.downed, { x: -0.64, y: 0, fall: -90 }),
        k(0.86, P.downed, { x: -0.68, y: 0.04, fall: -84 }),
        k(0.96, P.downed, { x: -0.7, y: 0, fall: -90 }),
      ] },
      contacts: [{ t: 0.3, target: "rex", kind: "ko", height: 1.2 }],
    };
    case "served": return {
      player: { after: "hold", keys: [k(0, P.guard, { x: 0 }), k(0.4, P.relaxed, { x: -0.08 })] },
      rex: { after: "hold", keys: [k(0, P.guard), k(0.3, P.relaxed), k(0.5, P.nod), k(0.75, P.relaxed)] },
      contacts: [],
    };
    case "timeout": return {
      player: { after: "hold", keys: [k(0, P.guard, { x: 0 }), k(0.45, P.exhausted, { x: -0.12, y: -0.04 })] },
      rex: { after: "hold", keys: [k(0, P.guard), k(0.4, P.taunt)] },
      contacts: [],
    };
  }
}

const smooth = (u: number) => u * u * (3 - 2 * u);
const snap = (u: number) => 1 - Math.pow(1 - u, 4);
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const full = (pose: PoseOverride): Pose => ({ ...GUARD, ...pose });

/** Root values carry over from the previous key when a key leaves them out. */
function resolved(keys: Key[]) {
  let x = 0, y = 0, z = 0, spin = 0, fall = 0;
  return keys.map((key) => {
    x = key.x ?? x; y = key.y ?? y; z = key.z ?? z; spin = key.spin ?? spin; fall = key.fall ?? fall;
    return { t: key.t, pose: full(key.pose), x, y, z, spin, fall, ease: key.ease ?? "smooth" };
  });
}

export function trackEnd(track: Track) {
  return track.keys[track.keys.length - 1].t;
}

export function sampleTrack(track: Track, t: number): Sample {
  const keys = resolved(track.keys);
  const next = keys.findIndex((key) => key.t > t);
  if (next === 0) return keys[0];
  if (next === -1) return keys[keys.length - 1];
  const a = keys[next - 1], b = keys[next];
  const u = (b.ease === "snap" ? snap : smooth)((t - a.t) / (b.t - a.t));
  return { ...blendSample(a, b, u), spin: mix(a.spin, b.spin, u) };
}

export function blendSample(a: Sample, b: Sample, u: number): Sample {
  const pose = {} as Record<Bone, Euler>;
  for (const bone of BONES) pose[bone] = [0, 1, 2].map((i) => mix(a.pose[bone][i], b.pose[bone][i], u)) as unknown as Euler;
  const turn = ((((b.spin - a.spin) % 360) + 540) % 360) - 180;
  return { pose, x: mix(a.x, b.x, u), y: mix(a.y, b.y, u), z: mix(a.z, b.z, u), spin: a.spin + turn * u, fall: mix(a.fall, b.fall, u) };
}

/** Light fighting-stance bounce while nobody is striking: no strikes, no lunges. */
export function guardIdle(t: number, rex: boolean): Sample {
  const phase = t * 2 * Math.PI * 1.5 + (rex ? 1.9 : 0);
  const bob = Math.sin(phase);
  const arm = bob * 4;
  return {
    pose: {
      ...GUARD,
      torso: [GUARD.torso[0] + bob * 2, Math.sin(phase / 3) * 6, 0],
      "arm-right": [0, GUARD["arm-right"][1] + arm, GUARD["arm-right"][2] - arm],
      "arm-left": [0, GUARD["arm-left"][1] - arm, GUARD["arm-left"][2] + arm],
    },
    x: Math.sin(phase / 3) * 0.035,
    y: Math.abs(bob) * 0.025 - 0.012,
    z: 0,
    spin: 0,
    fall: 0,
  };
}

/** Choreography time after the hit-stops of every contact already reached. */
export function choreoTime(elapsed: number, contacts: readonly Contact[]) {
  let paused = 0;
  for (const contact of [...contacts].sort((a, b) => a.t - b.t)) {
    if (elapsed < contact.t + paused) break;
    const stop = HIT_STOP[contact.kind];
    if (elapsed < contact.t + paused + stop) return contact.t;
    paused += stop;
  }
  return elapsed - paused;
}

/** Centre distance between the fighters at choreography time t. */
export function separation(move: Exchange, gap: number, t: number) {
  return gap - sampleTrack(move.player, t).x - sampleTrack(move.rex, t).x;
}
