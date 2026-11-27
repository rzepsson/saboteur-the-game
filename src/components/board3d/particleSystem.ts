// Voxel particles (little cubes, to match the Blockbench look) for dust puffs,
// rock debris and gold sparkles. Plain module state, simulated on the CPU and
// drawn by <Particles> as one InstancedMesh.

import * as THREE from "three";

export type BurstKind = "dust" | "debris" | "sparkle" | "spark" | "flame";

type Particle = {
  p: THREE.Vector3;
  v: THREE.Vector3;
  spin: THREE.Vector3;
  rot: THREE.Euler;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  drag: number;
  color: THREE.Color;
  twinkle: boolean;
};

export const MAX_PARTICLES = 700;

const PALETTES: Record<BurstKind, string[]> = {
  dust: ["#a77a45", "#8c6235", "#c49a62", "#6e4a26"],
  debris: ["#8d8478", "#6a6359", "#9a9286", "#5c3a17"],
  sparkle: ["#ffd84a", "#fff3a0", "#f2b51f", "#ffffff"],
  spark: ["#ffcf6b", "#ff9b3d", "#fff2b0"],
  flame: ["#e0533d", "#ff7a2e", "#ff9b3d", "#ffb347", "#ffd84a"],
};

export type ParticleSystem = {
  burst: (kind: BurstKind, at: THREE.Vector3, count?: number) => void;
  // Advances the simulation and writes it into `mesh`.
  step: (delta: number, mesh: THREE.InstancedMesh) => void;
};

// Spawning goes through a plain object so board pieces can trigger bursts
// without re-rendering React.
export function createParticleSystem(): ParticleSystem {
  const particles: Particle[] = [];
  const dummy = new THREE.Object3D();
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  return {
    burst(kind, at, count) {
      const palette = PALETTES[kind];
      const n =
        count ?? (kind === "dust" ? 26 : kind === "debris" ? 22 : kind === "sparkle" ? 40 : 10);
      for (let i = 0; i < n && particles.length < MAX_PARTICLES; i++) {
        const angle = Math.random() * Math.PI * 2;
        let speed: number;
        let up: number;
        let size: number;
        let life: number;
        let gravity: number;
        let drag: number;
        switch (kind) {
          case "dust":
            speed = rand(0.6, 1.6);
            up = rand(0.3, 1.1);
            size = rand(0.05, 0.11);
            life = rand(0.6, 1.1);
            gravity = 0.6;
            drag = 3.2;
            break;
          case "debris":
            speed = rand(0.8, 2.2);
            up = rand(1.6, 3.2);
            size = rand(0.05, 0.12);
            life = rand(0.7, 1.2);
            gravity = 9;
            drag = 0.6;
            break;
          case "sparkle":
            speed = rand(0.2, 0.9);
            up = rand(1.2, 2.6);
            size = rand(0.03, 0.07);
            life = rand(0.9, 1.8);
            gravity = 0.4;
            drag = 1.4;
            break;
          case "flame":
            speed = rand(0.03, 0.15);
            up = rand(0.6, 1.2);
            size = rand(0.05, 0.1);
            life = rand(0.3, 0.55);
            gravity = -0.8;
            drag = 1.5;
            break;
          default:
            speed = rand(0.1, 0.4);
            up = rand(0.3, 0.7);
            size = rand(0.015, 0.03);
            life = rand(0.4, 0.8);
            gravity = -0.2;
            drag = 1;
        }
        particles.push({
          p: at
            .clone()
            .add(
              kind === "flame"
                ? new THREE.Vector3(rand(-0.15, 0.15), 0, rand(-0.15, 0.15))
                : new THREE.Vector3(rand(-0.25, 0.25), rand(0, 0.1), rand(-0.25, 0.25)),
            ),
          v: new THREE.Vector3(Math.cos(angle) * speed, up, Math.sin(angle) * speed),
          spin: new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-8, 8)),
          rot: new THREE.Euler(rand(0, 3), rand(0, 3), rand(0, 3)),
          life,
          maxLife: life,
          size,
          gravity,
          drag,
          color: new THREE.Color(palette[Math.floor(Math.random() * palette.length)]),
          twinkle: kind === "sparkle" || kind === "spark",
        });
      }
    },
    step(rawDelta, mesh) {
      const delta = Math.min(rawDelta, 1 / 20);
      const list = particles;
      let alive = 0;
      for (let i = 0; i < list.length; i++) {
        const pt = list[i];
        pt.life -= delta;
        if (pt.life <= 0) continue;
        pt.v.y -= pt.gravity * delta;
        pt.v.multiplyScalar(Math.max(0, 1 - pt.drag * delta));
        pt.p.addScaledVector(pt.v, delta);
        if (pt.p.y < 0.02 && pt.gravity > 1) {
          pt.p.y = 0.02;
          pt.v.y *= -0.3;
          pt.v.x *= 0.6;
          pt.v.z *= 0.6;
        }
        pt.rot.x += pt.spin.x * delta;
        pt.rot.y += pt.spin.y * delta;
        pt.rot.z += pt.spin.z * delta;
        list[alive++] = pt;
      }
      list.length = alive;

      for (let i = 0; i < alive; i++) {
        const pt = list[i];
        const t = pt.life / pt.maxLife;
        let s = pt.size * Math.min(1, t * 3);
        if (pt.twinkle) s *= 0.6 + 0.4 * Math.abs(Math.sin(pt.life * 18 + i));
        dummy.position.copy(pt.p);
        dummy.rotation.copy(pt.rot);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, pt.color);
      }
      mesh.count = alive;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
