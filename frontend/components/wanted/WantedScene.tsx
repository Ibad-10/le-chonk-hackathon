"use client";

import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Group, Mesh, MeshStandardMaterial, OrthographicCamera, PointLight } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { usePrefersReducedMotion } from "@/components/base/usePrefersReducedMotion";
import { BONES, blendSample, choreoTime, exchange, guardIdle, sampleTrack, trackEnd, type Exchange, type FightKind, type Sample } from "@/lib/fight-choreography";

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

const DEG = Math.PI / 180;
// While a sent move is waiting on the guard's reply, trade the same exchanges as the arena: a blocked combo, then a parried counter.
const LOOP: FightKind[] = ["attack", "parry"];
const MOVES = LOOP.map(kind => exchange(kind, 1.8));
const LOOP_S = 1.3;
const ease = (u: number) => { const v = Math.min(Math.max(u, 0), 1); return v * v * (3 - 2 * v); };
const stillTime = (move: Exchange) => Math.max(...move.contacts.map(c => c.t)) + 0.03;

function loopAt(elapsed: number, reduced: boolean) {
  const n = reduced ? 0 : Math.floor(elapsed / LOOP_S);
  const move = MOVES[n % MOVES.length];
  return { n, move, t: reduced ? stillTime(move) : choreoTime(elapsed - n * LOOP_S, move.contacts) };
}

function Fighter({ guard = false, defending = false, active = false, beat = 0, reduced = false }: { guard?: boolean; defending?: boolean; active?: boolean; beat?: number; reduced?: boolean }) {
  const { scene } = useGLTF(`/base/character-${guard ? "knight" : "soldier"}.glb`);
  const model = useMemo(() => sceneModel(scene, true), [scene]);
  const bones = useMemo(() => BONES.map(name => [name, model.getObjectByName(name)] as const), [model]);
  const root = useRef<Group>(null);
  const elapsed = useRef(0);
  const last = useRef<Sample>(guardIdle(0, guard));
  const from = useRef<Sample | null>(null);
  const fighting = active && !defending;
  const base = defending ? -0.35 : guard ? 0.9 : -0.9;
  const z = defending ? 0.6 : guard ? 0.25 : 0.95;
  const facing = defending ? 2.6 : guard ? -1.15 : 1.15;
  useEffect(() => { from.current = last.current; elapsed.current = 0; }, [fighting, beat]);
  useFrame(({ clock }, delta) => {
    if (!root.current) return;
    elapsed.current += Math.min(delta, 0.05);
    const idle = reduced ? { ...guardIdle(0, guard), x: 0, y: 0 } : guardIdle(clock.elapsedTime, guard);
    let target = idle;
    if (fighting) {
      const { n, move, t } = loopAt(elapsed.current, reduced);
      const track = guard ? move.rex : move.player;
      target = sampleTrack(track, t);
      if (!reduced) target = blendSample(target, idle, ease((t - trackEnd(track)) / 0.3));
      if (!reduced && n === 0 && from.current) target = blendSample(from.current, target, ease(t / 0.07));
    } else if (!reduced && from.current) target = blendSample(from.current, idle, ease(elapsed.current / 0.25));
    last.current = target;
    for (const [name, bone] of bones) {
      const [x, y, r] = target.pose[name];
      bone?.rotation.set(x * DEG, y * DEG, r * DEG);
    }
    const dir = guard ? -1 : 1;
    root.current.position.set(base + (defending ? 0 : dir * target.x), 0.03 + Math.max(target.y, -0.1), z + (defending ? 0 : target.z));
    root.current.rotation.y = facing + (defending ? 0 : target.spin * DEG);
  });
  return <group ref={root} position={[base, 0.03, z]} rotation={[0, facing, 0]} scale={2.7}><primitive object={model} /></group>;
}

/** Always mounted (zero intensity between hits) so a contact never adds a light and recompiles shaders. */
function ContactFlash({ active, beat, reduced }: { active: boolean; beat: number; reduced: boolean }) {
  const light = useRef<PointLight>(null);
  const spark = useRef<Mesh>(null);
  const elapsed = useRef(0);
  useEffect(() => { elapsed.current = 0; }, [active, beat]);
  useFrame((_, delta) => {
    if (!light.current || !spark.current) return;
    elapsed.current += Math.min(delta, 0.05);
    let glow = 0;
    if (active && !reduced) {
      const { move, t } = loopAt(elapsed.current, false);
      for (const contact of move.contacts) {
        const u = 1 - (t - contact.t) / 0.14;
        if (u > 0 && u <= 1 && u > glow) {
          glow = u;
          light.current.position.set(contact.target === "rex" ? 0.45 : -0.45, contact.height, 0.95);
          light.current.color.set(contact.kind === "hit" ? "#ffb554" : "#e8f4ff");
        }
      }
    }
    light.current.intensity = glow * 7;
    spark.current.position.copy(light.current.position);
    spark.current.scale.setScalar(0.05 + glow * 0.2);
    spark.current.visible = glow > 0;
  });
  return <>
    <pointLight ref={light} intensity={0} distance={2.6} />
    <mesh ref={spark} visible={false} rotation={[0.6, 0.4, 0.8]}><octahedronGeometry args={[1, 0]} /><meshBasicMaterial color="#fff3d2" transparent opacity={0.9} depthWrite={false} /></mesh>
  </>;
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
    {!defending && <ContactFlash active={active} beat={beat} reduced={reduced || prefersReducedMotion} />}
  </Canvas></SceneBoundary>;
}
