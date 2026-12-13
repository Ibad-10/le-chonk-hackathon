"use client";

import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { AnimationMixer, DoubleSide, Group, OrthographicCamera } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { GlbModel } from "@/components/base/GlbModel";
import { usePrefersReducedMotion } from "@/components/base/usePrefersReducedMotion";

function Fighter({ guard = false, defending = false, beat = 0, reduced = false }: { guard?: boolean; defending?: boolean; beat?: number; reduced?: boolean }) {
  const { scene, animations } = useGLTF(`/base/character-${guard ? "knight" : "soldier"}.glb`);
  const model = useMemo(() => clone(scene), [scene]);
  const mixer = useMemo(() => new AnimationMixer(model), [model]);
  const root = useRef<Group>(null);
  const elapsed = useRef(0);
  useEffect(() => {
    const pose = animations.find(a => a.name === (defending ? "idle" : guard ? "attack-melee-left" : "attack-melee-right")) ?? animations[0];
    if (pose) { const action = mixer.clipAction(pose); action.play(); if (reduced) { action.time = pose.duration * 0.45; action.paused = true; mixer.update(0); } }
    return () => { mixer.stopAllAction(); mixer.uncacheRoot(model); };
  }, [mixer, model, animations, guard, defending, reduced]);
  useEffect(() => { elapsed.current = 0; }, [beat]);
  useFrame((_, delta) => {
    if (reduced) return;
    const dt = Math.min(delta, 0.05); elapsed.current += dt; mixer.update(dt * 0.65);
    if (root.current && !defending) root.current.position.x = (guard ? 0.72 : -0.72) + Math.sin(elapsed.current * 2.8) * (guard ? -0.12 : 0.16);
  });
  return <group ref={root} position={[defending ? -0.35 : guard ? 0.72 : -0.72, 0.03, 0.6]} rotation={[0, defending ? 2.6 : guard ? -1.1 : 1.05, 0]} scale={2.8}><primitive object={model} /></group>;
}

function CameraFrame({ defending }: { defending: boolean }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const view = camera as OrthographicCamera;
    const width = defending ? 5.4 : 5.6;
    const height = width / (size.width / size.height);
    // The Three camera is an imperative external object, not React state.
    Object.assign(view, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2 });
    view.position.set(3.1, 2.8, 6.8); view.lookAt(0, 0.8, -0.3); view.updateProjectionMatrix();
  }, [camera, size, defending]);
  return null;
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <div className="wanted-scene-fallback">The vault is ready.<br />3D unavailable on this device.</div> : this.props.children; }
}

export default function WantedScene({ defending = false, beat = 0, reduced = false }: { defending?: boolean; beat?: number; reduced?: boolean }) {
  const prefersReducedMotion = usePrefersReducedMotion();
  return <SceneBoundary><Canvas aria-hidden="true" orthographic dpr={[1, 1.3]} camera={{ near: 0.1, far: 45 }} fallback={<div className="wanted-scene-fallback">3D unavailable · you can still play.</div>}>
    <color attach="background" args={["#17191c"]} />
    <CameraFrame defending={defending} />
    <hemisphereLight args={["#ece4d1", "#43333d", 2.5]} />
    <directionalLight position={[-3, 6, 5]} color="#fff0d2" intensity={3.4} />
    <directionalLight position={[3, 3, -4]} color="#c7cfd8" intensity={1.2} />
    <mesh position={[0, -0.05, 0]}><cylinderGeometry args={[3.3, 3, 0.22, 12]} /><meshStandardMaterial color="#635c5d" /></mesh>
    <gridHelper args={[6, 12, "#332e32", "#383439"]} position={[0, 0.07, 0]} />
    <Suspense fallback={null}>
      {[-1, 1].map(side => <group key={side}>
        <group position={[side * 1.8, 0, -1.6]} scale={2.5}><GlbModel model="tower-square" /></group>
        <group position={[side * 3, 0, -1.7]} scale={2.5}><GlbModel model="wall" /></group>
        <group position={[side * 2.5, 0, 0.5]} scale={0.9}><GlbModel model="pillar-stone" /></group>
        <group position={[side * 2.5, 0.75, 0.5]}><GlbModel model="lantern" /></group>
      </group>)}
      <group position={[0, 0, -1.35]} rotation={[0, Math.PI / 2, 0]} scale={2.7}><GlbModel model="gate" /><GlbModel model="metal-gate" /></group>
      <mesh position={[0, 1.5, -0.98]} rotation={[0, 0, Math.PI / 4]}><boxGeometry args={[0.36, 0.36, 0.07]} /><meshStandardMaterial color="#e8ddbc" emissive="#d6c8a6" emissiveIntensity={0.3} /></mesh>
      {!defending && <Fighter beat={beat} reduced={reduced || prefersReducedMotion} />}
      <Fighter guard defending={defending} beat={beat} reduced={reduced || prefersReducedMotion} />
      {defending && <mesh position={[0.65, 0.22, 0.85]}><boxGeometry args={[0.55, 0.45, 0.5]} /><meshStandardMaterial color="#857b69" /></mesh>}
    </Suspense>
    <mesh position={[0, 0.95, 0.85]} rotation={[0.18, 0.1, -0.8]}><ringGeometry args={[0.8, 0.84, 48, 1, 0, 2.9]} /><meshBasicMaterial color="#fff0c6" transparent opacity={0.75} side={DoubleSide} /></mesh>
    <mesh position={[0.07, 1, 0.88]} rotation={[0.18, 0.1, -0.95]}><ringGeometry args={[0.92, 0.94, 48, 1, 0, 2.5]} /><meshBasicMaterial color="#fff0c6" transparent opacity={0.5} side={DoubleSide} /></mesh>
  </Canvas></SceneBoundary>;
}
