"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Group, OrthographicCamera, PointLight } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { GlbModel } from "@/components/base/GlbModel";
import { arenaFraming, fighterBase } from "@/lib/arena-framing";
import {
  BONES, blendSample, choreoTime, exchange, guardIdle, sampleTrack, trackEnd,
  type Contact, type ContactKind, type Exchange, type Sample, type Track,
} from "@/lib/fight-choreography";
import type { FightEvent } from "@/lib/vault-fight";

export interface Beat {
  kind: FightEvent;
  id: number;
}

const DEG = Math.PI / 180;
const HIT_FLASH: Record<ContactKind, { size: number; jolt: number; gold: boolean }> = {
  block: { size: 0.7, jolt: 0.35, gold: false },
  parry: { size: 1, jolt: 0.5, gold: false },
  hit: { size: 1, jolt: 0.8, gold: true },
  heavy: { size: 1.3, jolt: 1.1, gold: true },
  ko: { size: 1.7, jolt: 1.6, gold: true },
};
const ease = (u: number) => { const v = Math.min(Math.max(u, 0), 1); return v * v * (3 - 2 * v); };
const IMPACT_SLOTS = 2;
const stillTime = (move: Exchange, track: Track) => move.contacts.length ? Math.max(...move.contacts.map((c) => c.t)) + 0.03 : trackEnd(track);
const fighterZ = (rex: boolean) => rex ? 0.12 : 0.82;

function Fighter({ rex = false, move, reduced, base }: { rex?: boolean; move: Exchange | null; reduced: boolean; base: number }) {
  const { scene } = useGLTF(`/base/character-${rex ? "knight" : "soldier"}.glb`);
  const model = useMemo(() => clone(scene), [scene]);
  const bones = useMemo(() => BONES.map((name) => [name, model.getObjectByName(name)] as const), [model]);
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const dir = rex ? -1 : 1;
  const elapsed = useRef(0);
  useEffect(() => { elapsed.current = 0; }, [move]);
  const last = useRef<Sample>(guardIdle(0, rex));
  const from = useRef<Sample | null>(null);
  useEffect(() => { from.current = last.current; }, [move]);

  useFrame(({ clock }, delta) => {
    if (!root.current || !body.current) return;
    elapsed.current += Math.min(delta, 0.05);
    const idle = reduced ? { ...guardIdle(0, rex), x: 0, y: 0 } : guardIdle(clock.elapsedTime, rex);
    let target = idle;
    if (move) {
      const track = rex ? move.rex : move.player;
      const t = reduced ? stillTime(move, track) : choreoTime(elapsed.current, move.contacts);
      target = sampleTrack(track, t);
      if (!reduced && track.after === "guard") target = blendSample(target, idle, ease((t - trackEnd(track)) / 0.3));
      if (!reduced && from.current) target = blendSample(from.current, target, ease(t / 0.07));
    }
    last.current = target;
    for (const [name, bone] of bones) {
      const [x, y, z] = target.pose[name];
      bone?.rotation.set(x * DEG, y * DEG, z * DEG);
    }
    root.current.position.set(base + dir * target.x, 0.025 + Math.max(target.y, -0.1), fighterZ(rex) + target.z);
    root.current.rotation.y = (rex ? -1.15 : 1.15) + target.spin * DEG;
    body.current.rotation.x = target.fall * DEG;
    body.current.position.y = target.fall < -45 ? 0.12 * Math.sin(-target.fall * DEG) : 0;
  });

  return (
    <group ref={root} position={[base, 0.025, fighterZ(rex)]} rotation={[0, rex ? -1.15 : 1.15, 0]}>
      <group ref={body}><group scale={2.8}><primitive object={model} /></group></group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.009, 0]} scale={[1, 0.8, 1]}>
        <circleGeometry args={[0.34, 28]} />
        <meshBasicMaterial color="#090e18" transparent opacity={0.46} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <ringGeometry args={[0.32, 0.36, 40]} />
        <meshBasicMaterial color={rex ? "#fc7c55" : "#65ebd6"} transparent opacity={0.75} />
      </mesh>
    </group>
  );
}

function Framing({ beat, move, reduced, portrait }: { beat: Beat | null; move: Exchange | null; reduced: boolean; portrait: boolean }) {
  const size = useThree((state) => state.size);
  const { centerX, cameraX, frameWidth, frameHeight, targetY } = arenaFraming(size.width, beat?.kind ?? null, portrait);
  const elapsed = useRef(0);
  useEffect(() => { elapsed.current = 0; }, [move]);
  useFrame(({ camera }, delta) => {
    const view = camera as OrthographicCamera;
    elapsed.current += Math.min(delta, 0.05);
    const real = elapsed.current;
    const t = move ? choreoTime(real, move.contacts) : 0;
    let jolt = 0, punch = 0;
    if (move && !reduced) for (const contact of move.contacts) {
      if (t < contact.t) continue;
      const since = t - contact.t, { jolt: strength } = HIT_FLASH[contact.kind];
      jolt += strength * Math.exp(-since * 11);
      punch = Math.max(punch, strength * 0.07 * Math.exp(-since * 4));
    }
    view.position.set(centerX + cameraX + Math.sin(real * 70) * jolt * 0.1, 2.85 + Math.cos(real * 57) * jolt * 0.06, 7.2);
    view.lookAt(centerX, targetY, 0.03);
    view.zoom = Math.min(size.width / frameWidth, size.height / frameHeight) * (1 + punch);
    view.updateProjectionMatrix();
  });
  return null;
}

function Impact({ move, contact, position, reduced }: { move: Exchange; contact: Contact; position: [number, number, number]; reduced: boolean }) {
  const group = useRef<Group>(null);
  const elapsed = useRef(0);
  const started = useRef<number | null>(null);
  const { size, gold } = HIT_FLASH[contact.kind];
  const finale = contact.kind === "ko";
  const flash = useRef<PointLight>(null);
  const particles = useRef<Group>(null);
  useFrame((_, delta) => {
    if (!group.current || reduced) return;
    elapsed.current += Math.min(delta, 0.05);
    if (started.current === null) {
      if (choreoTime(elapsed.current, move.contacts) < contact.t) return;
      started.current = elapsed.current;
    }
    const progress = Math.min((elapsed.current - started.current) / (finale ? 1.03 : 0.42), 1);
    particles.current?.children.forEach((particle, i) => {
      const angle = i * 2.39996;
      const reach = (0.1 + progress * (finale ? 1.3 : 0.5)) * size * (0.64 + (i % 6) * 0.12);
      particle.position.set(Math.cos(angle) * reach, Math.sin(angle) * reach - progress * progress * 0.4, (i % 5) * progress * 0.12);
      particle.rotateZ(delta * (i % 2 ? 4 : -4));
      particle.scale.setScalar(size * (1 - progress * 0.85));
    });
    if (flash.current) flash.current.intensity = (finale ? 72 : 18 * size) * Math.pow(1 - progress, 3);
    group.current.visible = progress < 1;
  });
  return (
    <>
    <pointLight ref={flash} position={position} color={gold ? "#ffb554" : "#5ff0ff"} intensity={0} distance={3.4} />
    <group ref={group} position={position} visible={false}>
      {!gold && <mesh rotation={[0, 0.25, 0]} scale={size}>
        <ringGeometry args={[0.16, 0.24, 6]} />
        <meshBasicMaterial color="#65ebff" transparent opacity={0.95} />
      </mesh>}
      <group ref={particles}>
      {Array.from({ length: finale ? 23 : gold ? 13 : 9 }, (_, i) => (
        <mesh key={i} rotation={[0, 0, Math.PI * i / 4]}>
          <boxGeometry args={i % 4 === 0 && gold ? [0.11, 0.08, 0.055] : [0.14, 0.023, 0.025]} />
          <meshBasicMaterial color={gold ? i % 4 === 0 ? "#b27946" : "#ffe18a" : "#a4faff"} />
        </mesh>
      ))}
      </group>
    </group>
    </>
  );
}

/** Where a strike lands: just in front of the struck fighter at the contact's height. */
function contactPoint(move: Exchange, contact: Contact, base: number): [number, number, number] {
  const rex = contact.target === "rex";
  const x = sampleTrack(rex ? move.rex : move.player, contact.t).x;
  const centre = rex ? base - x : -base + x;
  return [centre + (rex ? -0.26 : 0.26), contact.height, fighterZ(rex) + 0.2];
}

export default function ArenaScene({ beat, damaged, broken, reduced }: { beat: Beat | null; damaged: boolean; broken: boolean; reduced: boolean }) {
  const [portrait, setPortrait] = useState(() => window.matchMedia("(max-width: 630px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 630px)");
    const update = () => setPortrait(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const base = fighterBase(false, portrait);
  const move = useMemo(() => beat ? exchange(beat.kind, 2 * Math.abs(base), Math.floor(beat.id / 2)) : null, [beat, base]);

  return (
    <Canvas aria-hidden="true" orthographic dpr={0.9} camera={{ near: 0.1, far: 35 }}
      fallback={<div className="arena-fallback">3D unavailable · the fight is still playable</div>}>
      <color attach="background" args={["#101a21"]} />
      <fog attach="fog" args={["#101a21", 9, 17]} />
      <Framing beat={beat} move={move} reduced={reduced} portrait={portrait} />
      <hemisphereLight args={["#96a9cc", "#584355", 1.55]} />
      <directionalLight position={[-3, 6, 5]} color="#ffcca1" intensity={2.1} />
      <directionalLight position={[3, 3, -4]} color="#6fb6ff" intensity={2.35} />
      <pointLight position={[0, 1.3, -1.4]} color="#ffd58d" intensity={broken ? 30 : 5} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[36, 36]} />
        <meshStandardMaterial color="#263335" roughness={0.92} />
      </mesh>
      <gridHelper args={[7, 10, "#52647b", "#39465a"]} position={[0, 0.008, 0]} />
      <Suspense fallback={null}>
        {[-1, 1].map((side) => (
          <group key={side}>
            <group position={[side * 1.38, 0, -1.36]} scale={1.55}><GlbModel model="tower-square" /></group>
            <group position={[side * 2.67, 0, -1.42]} scale={1.65}><GlbModel model="wall" /></group>
            <group position={[side * 1.3, 0.06, -0.68]} scale={0.77}><GlbModel model="pillar-stone" /></group>
            <group position={[side * 1.3, 0.68, -0.68]} scale={0.86}><GlbModel model="lantern" /></group>
            <mesh position={[side * 1.3, 0.79, -0.57]}>
              <sphereGeometry args={[0.055, 10, 8]} />
              <meshBasicMaterial color={side === 1 ? "#ffbd73" : "#86d9ff"} />
            </mesh>
            {[0, 1, 2].map((i) => <mesh key={i} position={[side * (0.52 + i * 0.19), 0.08, -0.96 + i * 0.05]}>
              <cylinderGeometry args={[0.11, 0.11, 0.12 + i * 0.05, 12]} />
              <meshStandardMaterial color="#e1a150" roughness={0.44} metalness={0.4} />
            </mesh>)}
          </group>
        ))}
        <group position={[0, 0, -1.42]} rotation={[0, Math.PI / 2, 0]} scale={2.35}>
          <GlbModel model="gate" />
          <group position={[broken ? 0.18 : 0, broken ? 0.04 : 0, 0]} rotation={[0, 0, broken ? -1.44 : 0]}>
            <GlbModel model="metal-gate" />
          </group>
        </group>
        {damaged && !broken && <group position={[0, 0.97, -1.03]}>
          {[-1, 0, 1].map((i) => <mesh key={i} position={[i * 0.095, i * -0.13, 0]} rotation={[0, 0, i === 0 ? -0.7 : 0.72]}>
            <boxGeometry args={[0.035, 0.22, 0.028]} />
            <meshBasicMaterial color="#ffb350" />
          </mesh>)}
        </group>}
        <mesh position={[0, 1.49, -1.02]} rotation={[0, 0, Math.PI / 4]}>
          <boxGeometry args={[0.23, 0.23, 0.08]} />
          <meshStandardMaterial color={broken ? "#ffd580" : damaged ? "#ed8b54" : "#54e0cd"} emissive={broken ? "#ffad3d" : damaged ? "#dc5a24" : "#38bfa4"} emissiveIntensity={1.8} />
        </mesh>
        <Fighter move={move} reduced={reduced} base={base} />
        <Fighter rex move={move} reduced={reduced} base={-base} />
      </Suspense>
      {/* A fixed number of always-visible flash lights, so a contact never changes the light count and recompiles shaders mid-fight. */}
      {Array.from({ length: IMPACT_SLOTS }, (_, i) => {
        const contact = move?.contacts[i];
        return move && beat && contact
          ? <Impact key={`${beat.id}-${i}`} move={move} contact={contact} position={contactPoint(move, contact, -base)} reduced={reduced} />
          : <pointLight key={`idle-${i}`} intensity={0} />;
      })}
    </Canvas>
  );
}
