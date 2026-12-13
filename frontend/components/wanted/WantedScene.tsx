"use client";

import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { AnimationMixer, DoubleSide, Group, Mesh, MeshStandardMaterial, OrthographicCamera } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { usePrefersReducedMotion } from "@/components/base/usePrefersReducedMotion";

// Clone materials as well as skeletons: never recolor the shared /base assets.
function sceneModel(scene: Group, character = false) {
  const model = clone(scene);
  model.traverse(node => {
    if (!(node instanceof Mesh)) return;
    node.castShadow = true;
    node.receiveShadow = true;
    const shade = (source: MeshStandardMaterial) => {
      const material = source.clone();
      material.roughness = 1;
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
          float wantedLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = mix(vec3(wantedLuma), diffuseColor.rgb, ${character ? "0.7" : "0.1"}) * vec3(${character ? "0.85, 0.9, 1.0" : "0.2, 0.2, 0.22"});`);
      };
      material.customProgramCacheKey = () => character ? "wanted-character" : "wanted-keep";
      return material;
    };
    node.material = Array.isArray(node.material) ? node.material.map(shade) : shade(node.material);
  });
  return model;
}

function VaultAsset({ model }: { model: string }) {
  const { scene } = useGLTF(`/base/${model}.glb`);
  const styled = useMemo(() => sceneModel(scene), [scene]);
  return <primitive object={styled} />;
}

function Fighter({ guard = false, defending = false, active = false, beat = 0, reduced = false }: { guard?: boolean; defending?: boolean; active?: boolean; beat?: number; reduced?: boolean }) {
  const { scene, animations } = useGLTF(`/base/character-${guard ? "knight" : "soldier"}.glb`);
  const model = useMemo(() => sceneModel(scene, true), [scene]);
  const mixer = useMemo(() => new AnimationMixer(model), [model]);
  const root = useRef<Group>(null);
  const elapsed = useRef(0);
  useEffect(() => {
    const pose = animations.find(a => a.name === (active && !defending ? guard ? "attack-melee-left" : "attack-melee-right" : "idle"));
    if (pose) { const action = mixer.clipAction(pose); action.play(); if (reduced) { action.time = pose.duration * 0.45; action.paused = true; mixer.update(0); } }
    return () => { mixer.stopAllAction(); mixer.uncacheRoot(model); };
  }, [mixer, model, animations, guard, defending, active, reduced]);
  useEffect(() => { elapsed.current = 0; }, [beat, active]);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (!reduced) { elapsed.current += dt; mixer.update(dt * 0.65); }
    if (root.current && !defending) root.current.position.x = (guard ? 0.9 : -0.9) + (active && !reduced ? Math.sin(elapsed.current * 2.8) * (guard ? -0.08 : 0.1) : 0);
  });
  return <group ref={root} position={[defending ? -0.35 : guard ? 0.9 : -0.9, 0.03, 0.6]} rotation={[0, defending ? 2.6 : guard ? -1.1 : 1.05, 0]} scale={2.7}><primitive object={model} /></group>;
}

function CameraFrame({ defending, hero }: { defending: boolean; hero: boolean }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const view = camera as OrthographicCamera;
    const width = defending ? 5.9 : hero && size.width / size.height > 1.5 ? 7.4 : 5.6;
    const height = width / (size.width / size.height);
    // The Three camera is an imperative external object, not React state.
    Object.assign(view, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2 });
    view.position.set(0.8, 2.8, 7.4); view.lookAt(0, 1.2, -0.3); view.updateProjectionMatrix();
  }, [camera, size, defending, hero]);
  return null;
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <div className="wanted-scene-fallback">The vault is ready.<br />3D unavailable on this device.</div> : this.props.children; }
}

export default function WantedScene({ defending = false, hero = false, active = false, beat = 0, reduced = false }: { defending?: boolean; hero?: boolean; active?: boolean; beat?: number; reduced?: boolean }) {
  const prefersReducedMotion = usePrefersReducedMotion();
  return <SceneBoundary><Canvas aria-hidden="true" shadows orthographic dpr={[1, 1.3]} camera={{ near: 0.1, far: 45 }} fallback={<div className="wanted-scene-fallback">3D unavailable · you can still play.</div>}>
    <color attach="background" args={["#17191c"]} />
    <CameraFrame defending={defending} hero={hero} />
    <hemisphereLight args={["#ece4d1", "#28222c", 1]} />
    <directionalLight castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={5} shadow-camera-bottom={-3} shadow-bias={-0.001} position={[-3, 6, 5]} color="#fff0d2" intensity={2.8} />
    <directionalLight position={[3, 3, -4]} color="#c7cfd8" intensity={0.8} />
    <pointLight position={[0, 1, 1.5]} color="#ffe7ae" intensity={0.8} distance={3} />
    <mesh receiveShadow position={[0, -0.05, 0]}><cylinderGeometry args={[3.3, 3, 0.22, 12]} /><meshStandardMaterial color="#635c5d" /></mesh>
    <gridHelper args={[6, 12, "#332e32", "#383439"]} position={[0, 0.07, 0]} />
    <Suspense fallback={null}>
      {[-1, 1].map(side => <group key={side}>
        <group position={[side * 1.8, 0, -1.6]} scale={2.5}><VaultAsset model="tower-square" /></group>
        <group position={[side * 3, 0, -1.7]} scale={2.5}><VaultAsset model="wall" /></group>
        <group position={[side * 2.5, 0, 0.5]} scale={0.9}><VaultAsset model="pillar-stone" /></group>
        <group position={[side * 2.5, 0.75, 0.5]}><VaultAsset model="lantern" /></group>
      </group>)}
      <group position={[0, 0, -1.35]} rotation={[0, Math.PI / 2, 0]} scale={2.7}><VaultAsset model="gate" /><VaultAsset model="metal-gate" /></group>
      <mesh position={[0, 1.5, -0.98]} rotation={[0, 0, Math.PI / 4]}><boxGeometry args={[0.36, 0.36, 0.07]} /><meshStandardMaterial color="#e8ddbc" emissive="#d6c8a6" emissiveIntensity={0.3} /></mesh>
      {!defending && <Fighter active={active} beat={beat} reduced={reduced || prefersReducedMotion} />}
      <Fighter guard defending={defending} active={active} beat={beat} reduced={reduced || prefersReducedMotion} />
      {defending && <mesh position={[0.65, 0.22, 0.85]}><boxGeometry args={[0.55, 0.45, 0.5]} /><meshStandardMaterial color="#857b69" /></mesh>}
    </Suspense>
    {active && !defending && [0.68, 0.75, 0.83, 0.92].map((radius, i) => <mesh key={radius} position={[-0.12, 0.84, 1.25]} rotation={[0.18, 0.1, -0.95 + i * 0.04]}><ringGeometry args={[radius, radius + (i === 0 ? 0.065 : 0.018), 48, 1, 0, 2.9]} /><meshBasicMaterial color="#fff0c6" transparent opacity={0.85 - i * 0.16} side={DoubleSide} depthWrite={false} /></mesh>)}
  </Canvas></SceneBoundary>;
}
