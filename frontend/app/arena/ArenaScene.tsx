"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { AnimationMixer, Group, LoopOnce, OrthographicCamera, PointLight } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { GlbModel } from "@/components/base/GlbModel";
import { arenaFraming, fighterFootwork } from "@/lib/arena-framing";
import type { FightEvent } from "@/lib/vault-fight";

export interface Beat {
  kind: FightEvent;
  id: number;
}

type Pose = "idle" | "attack-melee-right" | "attack-melee-left" | "attack-kick-right" | "emote-no" | "emote-yes" | "die";

const impactBeat = (beat: Beat | null) => beat && ["parry", "gate_hit", "vault_break"].includes(beat.kind);
const arc = (time: number, duration: number) => Math.sin(Math.PI * Math.min(time / duration, 1));

function Fighter({ rex = false, beat, reduced, portrait }: { rex?: boolean; beat: Beat | null; reduced: boolean; portrait: boolean }) {
  const { scene, animations } = useGLTF(`/base/character-${rex ? "knight" : "soldier"}.glb`);
  const model = useMemo(() => clone(scene), [scene]);
  const mixer = useMemo(() => new AnimationMixer(model), [model]);
  const root = useRef<Group>(null);
  const { base, lunge } = fighterFootwork(rex, beat?.kind ?? null, portrait);
  let pose: Pose = "idle";
  switch (beat?.kind) {
    case "attack": if (!rex) pose = "attack-melee-right"; break;
    case "parry": pose = rex ? "attack-melee-left" : "emote-no"; break;
    case "gate_hit": pose = rex ? "emote-no" : "attack-kick-right"; break;
    case "vault_break": pose = rex ? "die" : "emote-yes"; break;
    case "served": pose = "emote-yes"; break;
    case "timeout": pose = rex ? "emote-yes" : "emote-no"; break;
  }

  useEffect(() => () => { mixer.stopAllAction(); mixer.uncacheRoot(model); }, [model, mixer]);

  useEffect(() => {
    const clip = animations.find((item) => item.name === pose);
    if (!clip) return;
    const action = mixer.clipAction(clip).reset();
    if (pose !== "idle") {
      action.setLoop(LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    action.play();
    if (reduced) {
      action.time = clip.duration * (pose === "idle" ? 0 : 0.75);
      action.paused = true;
      mixer.update(0);
    }
    return () => { action.stop(); };
  }, [animations, mixer, pose, beat?.id, reduced]);

  const elapsed = useRef(0);
  useEffect(() => { elapsed.current = 0; }, [beat]);
  useFrame((_, delta) => {
    if (!root.current) return;
    elapsed.current += delta;
    const t = elapsed.current;
    if (!impactBeat(beat) || t > 0.078 || reduced) mixer.update(delta);
    const guard = Math.sin(t * 3.7 + (rex ? 2.2 : 0));
    const terminal = beat?.kind === "vault_break";
    const sway = reduced || terminal ? 0 : guard * 0.09;
    root.current.position.x = base + sway + (reduced ? 0 : lunge * arc(t, 0.53));
    root.current.position.z = (rex ? 0.38 : 0.62) + sway * (rex ? 1 : -1);
    root.current.rotation.z = reduced || terminal ? 0 : -sway * 0.46;
  });

  return (
    <group ref={root} position={[base, 0.025, 0.75]} rotation={[0, rex ? -1.15 : 1.15, 0]}>
      <group scale={2.8}><primitive object={model} /></group>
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

function Framing({ beat, reduced, portrait }: { beat: Beat | null; reduced: boolean; portrait: boolean }) {
  const { camera, size } = useThree();
  const { centerX, cameraX, frameWidth, frameHeight, targetY } = arenaFraming(size.width, beat?.kind ?? null, portrait);
  const elapsed = useRef(0);
  useEffect(() => { elapsed.current = 0; }, [beat]);
  useFrame((_, delta) => {
    const view = camera as OrthographicCamera;
    elapsed.current += delta;
    const t = elapsed.current;
    const jolt = !reduced && impactBeat(beat) ? Math.exp(-t * 10) : 0;
    const punch = reduced || !beat ? 0 : arc(t, beat.kind === "vault_break" ? 0.95 : 0.52) * (impactBeat(beat) ? 0.11 : 0.065);
    view.position.set(centerX + cameraX + Math.sin(t * 70) * jolt * 0.13, 2.85 + Math.cos(t * 57) * jolt * 0.08, 7.2);
    view.lookAt(centerX, targetY, 0.03);
    view.zoom = Math.min(size.width / frameWidth, size.height / frameHeight) * (1 + punch);
    view.updateProjectionMatrix();
  });
  return null;
}

function Impact({ beat, reduced }: { beat: Beat; reduced: boolean }) {
  const group = useRef<Group>(null);
  const elapsed = useRef(0);
  const gold = beat.kind !== "parry";
  const finale = beat.kind === "vault_break";
  const flash = useRef<PointLight>(null);
  const particles = useRef<Group>(null);
  useFrame((_, delta) => {
    if (!group.current || reduced) return;
    elapsed.current += delta;
    const progress = Math.min(elapsed.current / (finale ? 1.03 : 0.56), 1);
    particles.current?.children.forEach((particle, i) => {
      const angle = i * 2.39996;
      const reach = (0.24 + progress * (finale ? 1.42 : 0.53)) * (0.64 + (i % 6) * 0.12);
      particle.position.set(Math.cos(angle) * reach, Math.sin(angle) * reach - progress * progress * 0.45, (i % 5) * progress * 0.12);
      particle.rotateZ(delta * (i % 2 ? 4 : -4));
      particle.scale.setScalar(1 - progress * 0.85);
    });
    if (flash.current) flash.current.intensity = (finale ? 72 : 15) * Math.pow(1 - progress, 3);
    group.current.visible = progress < 1;
  });
  return (
    <group ref={group} position={beat.kind === "parry" ? [0.42, 0.71, 0.88] : [0, 0.94, -0.62]}>
      <pointLight ref={flash} color={gold ? "#ffb554" : "#5ff0ff"} intensity={0} distance={3.4} />
      {!gold && <mesh rotation={[0, 0.25, 0]}>
        <ringGeometry args={[0.24, 0.34, 6]} />
        <meshBasicMaterial color="#65ebff" transparent opacity={0.95} />
      </mesh>}
      <group ref={particles}>
      {Array.from({ length: finale ? 23 : 13 }, (_, i) => {
        const angle = Math.PI * i / 4;
        return (
          <mesh key={i} position={[Math.cos(angle) * 0.31, Math.sin(angle) * 0.31, 0]} rotation={[0, 0, angle]}>
            <boxGeometry args={i % 4 === 0 && gold ? [0.11, 0.08, 0.055] : [0.14, 0.023, 0.025]} />
            <meshBasicMaterial color={gold ? i % 4 === 0 ? "#b27946" : "#ffe18a" : "#a4faff"} />
          </mesh>
        );
      })}
      </group>
    </group>
  );
}

export default function ArenaScene({ beat, damaged, broken, reduced }: { beat: Beat | null; damaged: boolean; broken: boolean; reduced: boolean }) {
  const [portrait, setPortrait] = useState(() => window.matchMedia("(max-width: 630px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 630px)");
    const update = () => setPortrait(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return (
    <Canvas aria-hidden="true" orthographic dpr={0.9} camera={{ near: 0.1, far: 35 }}
      fallback={<div className="arena-fallback">3D unavailable · the fight is still playable</div>}>
      <color attach="background" args={["#101a21"]} />
      <fog attach="fog" args={["#101a21", 9, 17]} />
      <Framing beat={beat} reduced={reduced} portrait={portrait} />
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
        <Fighter beat={beat} reduced={reduced} portrait={portrait} />
        <Fighter rex beat={beat} reduced={reduced} portrait={portrait} />
      </Suspense>
      {beat && ["parry", "gate_hit", "vault_break"].includes(beat.kind) && <Impact key={beat.id} beat={beat} reduced={reduced} />}
    </Canvas>
  );
}
