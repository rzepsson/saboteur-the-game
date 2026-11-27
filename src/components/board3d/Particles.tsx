import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MAX_PARTICLES, type ParticleSystem } from "./particleSystem.js";

export function Particles({ system }: { system: ParticleSystem }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3);
    m.count = 0;
  }, []);

  useFrame((_, delta) => {
    if (mesh.current) system.step(delta, mesh.current);
  });

  return (
    <instancedMesh ref={mesh} args={[geometry, material, MAX_PARTICLES]} frustumCulled={false} />
  );
}
