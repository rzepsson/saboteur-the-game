import { useCursor } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { BBModel } from "three-blockbench";
import {
  fadeMaterials,
  groupMeshes,
  setGroupVisible,
  WALL_TOP,
  type BoardAssets,
} from "./models.js";
import type { ParticleSystem } from "./particleSystem.js";
import { CLICK_DRAG_TOLERANCE } from "./space.js";

// Parses a fresh instance of an animated Blockbench model for one board piece.
function useModelInstance(create: () => Promise<BBModel>) {
  const [model, setModel] = useState<BBModel | null>(null);
  useEffect(() => {
    let alive = true;
    let loaded: BBModel | null = null;
    void create().then((m) => {
      loaded = m;
      m.scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          o.frustumCulled = false;
        }
      });
      if (alive) setModel(m);
    });
    return () => {
      alive = false;
      loaded?.dispose();
    };
  }, [create]);
  return model;
}

// Ladder out of the mine plus a swinging lantern that actually lights the board.
export function StartProps({ assets }: { assets: BoardAssets }) {
  const model = useModelInstance(assets.createStart);
  const mixer = useRef<THREE.AnimationMixer | null>(null);
  const light = useRef<THREE.PointLight>(null);

  useEffect(() => {
    if (!model) return;
    const m = model.createMixer();
    const clip = model.getAnimation("idle");
    if (clip) model.createAction(m, clip).play();
    mixer.current = m;
    return () => {
      m.stopAllAction();
      mixer.current = null;
    };
  }, [model]);

  useFrame((state, delta) => {
    mixer.current?.update(delta);
    if (light.current) {
      const t = state.clock.elapsedTime;
      light.current.intensity = 4 + Math.sin(t * 9) * 0.3 + Math.sin(t * 23.7) * 0.25;
    }
  });

  if (!model) return null;
  return (
    <>
      <primitive object={model.scene} />
      <pointLight
        ref={light}
        position={[0.22, 0.7, 0.34]}
        color="#ffb259"
        distance={5}
        decay={1.4}
        intensity={4}
      />
    </>
  );
}

type GoalProps = {
  assets: BoardAssets;
  particles: ParticleSystem;
  worldPosition: THREE.Vector3;
  // What this client knows is under the hatch (revealed for everyone, or peeked
  // privately with a map), null when unknown.
  known: string | null;
  revealed: boolean;
  peeked: boolean;
  selectable: boolean;
  onSelect: () => void;
};

const ringGeometry = new THREE.RingGeometry(0.64, 0.73, 4, 1, Math.PI / 4);
const ringMaterial = new THREE.MeshBasicMaterial({
  color: "#a78bfa",
  transparent: true,
  depthWrite: false,
  toneMapped: false,
});

// A covered goal card: wooden hatch over a gold heap or a boulder. The hatch
// swings open (Blockbench "open" clip) when the card is revealed, turns see-
// through when you've peeked at it, and pulses violet while a map is in play.
export function GoalProps({
  assets,
  particles,
  worldPosition,
  known,
  revealed,
  peeked,
  selectable,
  onSelect,
}: GoalProps) {
  const model = useModelInstance(assets.createGoal);
  const mixer = useRef<THREE.AnimationMixer | null>(null);
  const opened = useRef(false);
  const lidMaterials = useRef<THREE.Material[]>([]);
  const glow = useRef<THREE.PointLight>(null);
  const ring = useRef<THREE.Mesh>(null);
  const mountedAt = useRef(0);
  useEffect(() => {
    mountedAt.current = performance.now();
  }, []);
  const [hovered, setHovered] = useState(false);
  useCursor(selectable && hovered);

  // One-time setup: private hatch materials so fading one goal leaves others.
  useEffect(() => {
    if (!model) return;
    const lid = groupMeshes(model, "lid");
    const mats = model.materials.map((m) => {
      const c = m.clone();
      c.transparent = true;
      return c;
    });
    for (const mesh of lid) mesh.material = mats;
    lidMaterials.current = mats;
    mixer.current = model.createMixer();
    return () => {
      mixer.current?.stopAllAction();
      mixer.current = null;
      opened.current = false;
      mats.forEach((m) => m.dispose());
    };
  }, [model]);

  useEffect(() => {
    if (!model) return;
    setGroupVisible(model, "gold", known === "goal_gold");
    setGroupVisible(model, "stone", known === "goal_stone");
  }, [model, known]);

  // Open the hatch once the card is revealed.
  useEffect(() => {
    const m = mixer.current;
    if (!model || !m || !revealed || opened.current) return;
    const clip = model.getAnimation("open");
    if (!clip) return;
    const action = model.createAction(m, clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    // Cards already open when the page loads skip straight to the last frame.
    const animate = performance.now() - mountedAt.current > 1500;
    if (!animate) {
      m.setTime(clip.duration);
    } else {
      const burstAt = worldPosition.clone().setY(WALL_TOP);
      setTimeout(() => {
        particles.burst("dust", burstAt, 30);
        if (known === "goal_gold") particles.burst("sparkle", burstAt, 70);
        else particles.burst("debris", burstAt, 18);
      }, 250);
    }
    opened.current = true;
  }, [model, revealed, known, particles, worldPosition]);

  useFrame((state, delta) => {
    mixer.current?.update(delta);
    const t = state.clock.elapsedTime;
    const fade = peeked && !revealed ? 0.35 : 1;
    fadeMaterials(lidMaterials.current, fade, delta);
    if (glow.current) {
      const gold = known === "goal_gold" && (revealed || peeked);
      glow.current.intensity = gold ? 1.4 + Math.sin(t * 3) * 0.3 : 0;
    }
    if (ring.current) {
      ring.current.visible = selectable;
      const s = 1 + Math.sin(t * 5) * 0.04 + (hovered ? 0.06 : 0);
      ring.current.scale.setScalar(s);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = hovered
        ? 1
        : 0.55 + Math.sin(t * 5) * 0.25;
    }
    if (known === "goal_gold" && revealed && Math.random() < delta * 4) {
      particles.burst("spark", worldPosition.clone().setY(0.35), 1);
    }
  });

  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > CLICK_DRAG_TOLERANCE || !selectable) return;
    onSelect();
  };

  return (
    <group
      onClick={click}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {model && <primitive object={model.scene} />}
      {/* invisible hit box so the whole card is clickable even with the hatch open */}
      <mesh position-y={0.3} visible={false}>
        <boxGeometry args={[1, 0.6, 1]} />
      </mesh>
      <mesh
        ref={ring}
        geometry={ringGeometry}
        material={ringMaterial}
        rotation-x={-Math.PI / 2}
        position-y={0.56}
        raycast={() => null}
      />
      <pointLight
        ref={glow}
        position={[0, 0.5, 0]}
        color="#ffcf4a"
        distance={3}
        decay={1.5}
        intensity={0}
      />
    </group>
  );
}
