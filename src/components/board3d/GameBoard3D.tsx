// 3D game board: the same props as the 2D GameBoard, rendered with
// react-three-fiber from Blockbench models. Everything around the board (hand,
// players, overlays) stays in HTML.

import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Suspense, use, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import * as THREE from "three";
import { cellKey } from "../../lib/board.js";
import type { BoardMode } from "../game/GameBoard.js";
import type { BoardPlacement, GoalState } from "../game/types.js";
import { Ground } from "./Ground.js";
import { boardAssets, WALL_TOP } from "./models.js";
import { Particles } from "./Particles.js";
import { createParticleSystem, type ParticleSystem } from "./particleSystem.js";
import { GoalProps, StartProps } from "./Props.js";
import { cellPosition, cellToWorld } from "./space.js";
import { GhostTile, Tile } from "./Tiles.js";

export type GameBoard3DProps = {
  placements: BoardPlacement[];
  goals: GoalState[];
  peekedMap: Record<number, string>;
  mode: BoardMode;
  placeable: Set<string>;
  // The tunnel card being placed, for the hover preview.
  ghost: { subtype: string; flipped: boolean } | null;
  // Cell to preview the ghost on when the pointer is elsewhere (dev sandbox).
  previewCell?: string;
  // Each round gets a fresh scene: hatches closed, tiles dropping in again.
  round?: number;
  // Screen edges covered by HTML panels (px); the board is framed in the rest.
  insets?: Insets;
  onPlace: (x: number, y: number) => void;
  onRockfall: (x: number, y: number) => void;
  onMapPeek: (goalIndex: number) => void;
};

export default function GameBoard3D(props: GameBoard3DProps) {
  return (
    <div className="absolute inset-0">
      <Canvas
        shadows
        flat
        dpr={[1, 2]}
        camera={{ fov: 32, near: 0.1, far: 80, position: [0, 12, 9] }}
        gl={{ antialias: true, alpha: true }}
      >
        <Suspense fallback={null}>
          <BoardScene key={props.round ?? 0} {...props} />
        </Suspense>
      </Canvas>
    </div>
  );
}

function BoardScene(props: GameBoard3DProps) {
  const assets = use(boardAssets());
  const particles = useMemo(() => createParticleSystem(), []);
  const [pointerKey, setHoverKey] = useState<string | null>(null);
  const hoverKey = pointerKey ?? props.previewCell ?? null;
  const { placements, goals, peekedMap, mode, placeable, ghost } = props;
  // Cards already on the board when it first shows drop in one after another;
  // anything placed later drops immediately.
  const [initialCards] = useState(() => new Map(placements.map((p, i) => [placementId(p), i])));

  const occupied = useMemo(
    () =>
      new Set([
        ...placements.map((p) => cellKey(p.x, p.y)),
        ...goals.map((g) => cellKey(g.x, g.y)),
      ]),
    [placements, goals],
  );

  useBoardEffects(placements, particles);

  const ghostCell =
    mode === "place" && ghost && hoverKey && placeable.has(hoverKey)
      ? hoverKey.split(",").map(Number)
      : null;

  return (
    <>
      <CameraRig insets={props.insets ?? NO_INSETS} />
      <Lights />

      <Ground
        assets={assets}
        occupied={occupied}
        placeable={placeable}
        placing={mode === "place"}
        hoverKey={hoverKey}
        onHover={setHoverKey}
        onPlace={props.onPlace}
      />

      {placements.map((p) => (
        <Tile
          key={placementId(p)}
          assets={assets}
          subtype={p.subtype}
          flipped={p.flipped}
          position={cellPosition(p.x, p.y)}
          dropDelay={(initialCards.get(placementId(p)) ?? -1) * 0.05 + 0.05}
          removable={mode === "rockfall" && p.subtype !== "start"}
          onRemove={() => props.onRockfall(p.x, p.y)}
        >
          {p.subtype === "start" && <StartProps assets={assets} />}
        </Tile>
      ))}

      {goals.map((g) => {
        const peeked = peekedMap[g.index] ?? null;
        const known = g.revealed ? g.subtype : peeked;
        return (
          <Tile
            key={`goal-${g.index}`}
            assets={assets}
            subtype="goal_stone"
            flipped={false}
            position={cellPosition(g.x, g.y)}
            dropDelay={0.25 + g.index * 0.12}
            removable={false}
            onRemove={() => {}}
          >
            <GoalProps
              assets={assets}
              particles={particles}
              worldPosition={cellToWorld(g.x, g.y)}
              known={known}
              revealed={g.revealed}
              peeked={!g.revealed && peeked !== null}
              selectable={mode === "map"}
              onSelect={() => props.onMapPeek(g.index)}
            />
          </Tile>
        );
      })}

      {ghost && ghostCell && (
        <GhostTile
          assets={assets}
          subtype={ghost.subtype}
          flipped={ghost.flipped}
          position={cellPosition(ghostCell[0], ghostCell[1])}
        />
      )}

      <Particles system={particles} />
    </>
  );
}

// Placements carry no card id (the server keeps those private), so a tile is
// identified by its cell and shape.
function placementId(p: BoardPlacement): string {
  return `${p.x},${p.y}:${p.subtype}:${+p.flipped}`;
}

// Dust when a card lands, rubble when a rockfall clears one.
function useBoardEffects(placements: BoardPlacement[], particles: ParticleSystem) {
  const previous = useRef<Map<string, BoardPlacement> | null>(null);
  useEffect(() => {
    const current = new Map(placements.map((p) => [placementId(p), p]));
    const prev = previous.current;
    previous.current = current;
    if (!prev) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const [id, p] of current) {
      if (prev.has(id)) continue;
      const at = cellToWorld(p.x, p.y, WALL_TOP * 0.5);
      // Matches the tile drop animation length in Tile.
      timers.push(setTimeout(() => particles.burst("dust", at), 180));
    }
    for (const [id, p] of prev) {
      if (current.has(id)) continue;
      const at = cellToWorld(p.x, p.y, WALL_TOP * 0.6);
      particles.burst("debris", at, 34);
      particles.burst("dust", at, 40);
    }
    return () => timers.forEach(clearTimeout);
  }, [placements, particles]);
}

// Keeps the whole board in frame for any canvas size; the player can tilt and
// zoom a little, and the view springs back to the default framing on resize.
export type Insets = { top: number; right: number; bottom: number; left: number };
const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

function CameraRig({ insets }: { insets: Insets }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const { top, right, bottom, left } = insets;

  // Fit the board into the part of the canvas no panel covers.
  const distance = useMemo(() => {
    const freeW = Math.max(120, size.width - left - right);
    const freeH = Math.max(120, size.height - top - bottom);
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const halfTanV = Math.tan(vfov / 2) * (freeH / Math.max(1, size.height));
    const halfTanH = Math.tan(vfov / 2) * (freeW / Math.max(1, size.height));
    // The board is about 9×9; tilted it needs roughly this much half-extent.
    const halfH = 4.7;
    const halfW = 4.9;
    return Math.max(halfH / halfTanV, halfW / halfTanH);
  }, [size.width, size.height, camera.fov, top, right, bottom, left]);

  useEffect(() => {
    // Shift the projection so the board's centre lands in the free area.
    camera.setViewOffset(
      size.width,
      size.height,
      (right - left) / 2,
      (bottom - top) / 2,
      size.width,
      size.height,
    );
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height, top, right, bottom, left]);

  useEffect(() => {
    const dir = new THREE.Vector3(0, 0.82, 0.57).normalize();
    camera.position.copy(dir.multiplyScalar(distance));
    camera.lookAt(0, 0, 0.3);
    controls.current?.target.set(0, 0, 0.3);
    controls.current?.update();
  }, [camera, distance]);

  return (
    <>
      {/* Fog starts just behind the board whatever the camera distance. */}
      <fog attach="fog" args={["#140a02", distance * 1.05, distance * 2.2]} />
      <OrbitControls
        ref={controls}
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.12}
        minPolarAngle={0.25}
        maxPolarAngle={1.05}
        minAzimuthAngle={-0.6}
        maxAzimuthAngle={0.6}
        minDistance={distance * 0.55}
        maxDistance={distance * 1.15}
        rotateSpeed={0.5}
      />
    </>
  );
}

function Lights() {
  return (
    <>
      <hemisphereLight args={["#ffd9a8", "#2a1808", 0.75]} />
      <directionalLight
        position={[-4, 9, 5]}
        intensity={1.15}
        color="#ffe7c2"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[5, 4, -6]} intensity={0.35} color="#8fa8ff" />
    </>
  );
}
