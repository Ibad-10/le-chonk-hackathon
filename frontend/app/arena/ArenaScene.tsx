"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { AnimationMixer, Group, LoopOnce, OrthographicCamera } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { GlbModel } from "@/components/base/GlbModel";
import type { FightEvent } from "@/lib/vault-fight";

export interface Beat {
  kind: FightEvent;
  id: number;
}

type Pose = "idle" | "attack-melee-right" | "attack-melee-left" | "attack-kick-right" | "emote-no" | "emote-yes" | "die";

function Fighter({ rex = false, beat, reduced }: { rex?: boolean; beat: Beat | null; reduced: boolean }) {
  const { scene, animations } = useGLTF(`/base/character-${rex ? "knight" : "soldier"}.glb`);
  const model = useMemo(() => clone(scene), [scene]);
  const mixer = useMemo(() => new AnimationMixer(model), [model]);
  const root = useRef<Group>(null);
  const base = rex ? 1.03 : -1.03;
  let pose: Pose = "idle";
  switch (beat?.kind) {
    case "attack": if (!rex) pose = "attack-melee-right"; break;
    case "parry": pose = rex ? "attack-melee-left" : "emote-no"; break;
    case "gate_hit": pose = rex ? "emote-no" : "attack-kick-right"; break;
    case "vault_break": pose = rex ? "die" : "emote-yes"; break;
    case "served": pose = "emote-yes"; break;
    case "timeout": pose = rex ? "emote-yes" : "emote-no"; break;
  }

  useEffect(() => {
    model.traverse((node) => { node.castShadow = true; });
    return () => { mixer.stopAllAction(); mixer.uncacheRoot(model); };
  }, [model, mixer]);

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
    mixer.update(delta);
    if (!root.current) return;
    elapsed.current += delta;
    const pulse = reduced ? 0 : Math.sin(Math.PI * Math.min(elapsed.current / 0.66, 1));
    const travel = beat?.kind === "attack" && !rex ? 0.7 : beat?.kind === "parry" && rex ? -0.48 : beat?.kind === "gate_hit" && rex ? 0.26 : 0;
    root.current.position.x = base + travel * pulse;
  });

  return (
    <group ref={root} position={[base, 0.025, 0.75]} rotation={[0, rex ? -1.15 : 1.15, 0]}>
      <group scale={2.5}><primitive object={model} /></group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <ringGeometry args={[0.32, 0.36, 40]} />
        <meshBasicMaterial color={rex ? "#fc7c55" : "#65ebd6"} transparent opacity={0.75} />
      </mesh>
    </group>
  );
}

function Framing() {
  const { camera, size } = useThree();
  useEffect(() => {
    const view = camera as OrthographicCamera;
    view.position.set(0.42, 3.4, 7.8);
    view.lookAt(0, 0.78, -0.12);
    view.zoom = Math.min(size.width / 5.55, size.height / 3.55);
    view.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

function Impact({ beat, reduced }: { beat: Beat; reduced: boolean }) {
  const group = useRef<Group>(null);
  const elapsed = useRef(0);
  const gold = beat.kind !== "parry";
  useFrame((_, delta) => {
    if (!group.current || reduced) return;
    elapsed.current += delta;
    const progress = Math.min(elapsed.current / 0.6, 1);
    group.current.scale.setScalar(0.55 + progress * 1.35);
    group.current.visible = progress < 1;
  });
  return (
    <group ref={group} position={beat.kind === "parry" ? [0.18, 0.66, 0.81] : [0, 0.78, -0.72]}>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const angle = Math.PI * i / 4;
        return (
          <mesh key={i} position={[Math.cos(angle) * 0.31, Math.sin(angle) * 0.31, 0]} rotation={[0, 0, angle]}>
            <boxGeometry args={[0.16, 0.022, 0.025]} />
            <meshBasicMaterial color={gold ? "#ffc662" : "#a4faff"} />
          </mesh>
        );
      })}
    </group>
  );
}

export default function ArenaScene({ beat, damaged, broken, reduced }: { beat: Beat | null; damaged: boolean; broken: boolean; reduced: boolean }) {
  return (
    <Canvas aria-hidden="true" orthographic shadows="percentage" dpr={[1, 1.5]} camera={{ near: 0.1, far: 35 }}
      fallback={<div className="arena-fallback">3D unavailable · the fight is still playable</div>}>
      <color attach="background" args={["#101a21"]} />
      <fog attach="fog" args={["#101a21", 9, 17]} />
      <Framing />
      <hemisphereLight args={["#ace2ff", "#877156", 2.1]} />
      <directionalLight position={[-3, 6, 5]} color="#ffd7a1" intensity={2.8} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.001} />
      <pointLight position={[0, 1.3, -1.4]} color="#ffd58d" intensity={broken ? 24 : 5} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[36, 36]} />
        <meshStandardMaterial color="#263335" roughness={0.92} />
      </mesh>
      {Array.from({ length: 28 }, (_, i) => (
        <mesh key={i} position={[(i % 7 - 3) * 0.78, -0.04, (Math.floor(i / 7) - 1.5) * 0.78]}
          receiveShadow>
          <boxGeometry args={[0.754, 0.11, 0.754]} />
          <meshStandardMaterial color={i % 3 === 0 ? "#465257" : "#3b4a4c"} />
        </mesh>
      ))}
      <Suspense fallback={null}>
        {[-1, 1].map((side) => (
          <group key={side}>
            <group position={[side * 1.38, 0, -1.36]} scale={1.55}><GlbModel model="tower-square" /></group>
            <group position={[side * 2.67, 0, -1.42]} scale={1.25}><GlbModel model="wall" /></group>
          </group>
        ))}
        <group position={[0, 0, -1.42]} rotation={[0, Math.PI / 2, 0]} scale={2.35}>
          <GlbModel model="gate" />
          <group position={[broken ? 0.18 : 0, broken ? 0.04 : 0, 0]} rotation={[0, 0, broken ? -1.44 : 0]}>
            <GlbModel model="metal-gate" />
          </group>
        </group>
        <mesh position={[0, 1.49, -1.02]} rotation={[0, 0, Math.PI / 4]}>
          <boxGeometry args={[0.23, 0.23, 0.08]} />
          <meshStandardMaterial color={broken ? "#ffd580" : damaged ? "#ed8b54" : "#54e0cd"} emissive={broken ? "#ffad3d" : damaged ? "#dc5a24" : "#38bfa4"} emissiveIntensity={1.8} />
        </mesh>
        <Fighter beat={beat} reduced={reduced} />
        <Fighter rex beat={beat} reduced={reduced} />
      </Suspense>
      {beat && ["parry", "gate_hit", "vault_break"].includes(beat.kind) && <Impact key={beat.id} beat={beat} reduced={reduced} />}
    </Canvas>
  );
}
