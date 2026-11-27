// The lobby as a 3D scene: the players' dwarves gather around a campfire in
// front of the mine. Names float over their heads (plain DOM, see sceneLabels);
// the host can click a name to hand over the crown or kick them.

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, use, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Id } from "../../../convex/_generated/dataModel.js";
import type { Player } from "../../types/game.js";
import { DwarfModel, type DwarfClip } from "./DwarfModel.js";
import { lobbySceneAssets, type LobbySceneAssets } from "./models.js";
import { Particles } from "./Particles.js";
import { createParticleSystem, type ParticleSystem } from "./particleSystem.js";
import {
  createLabelRegistry,
  projectLabels,
  registerLabel,
  type LabelRegistry,
} from "./sceneLabels.js";

export type LobbySceneProps = {
  players: Player[];
  myPlayerId: Id<"players"> | null;
  maxPlayers: number;
  isHost: boolean;
  labels: {
    you: string;
    host: string;
    bot: string;
    freeSeat: string;
    addBot: string;
    makeHost: string;
    kick: string;
    confirm: string;
  };
  onMakeHost: (id: Id<"players">) => void;
  onKick: (id: Id<"players">) => void;
  // Host only: a free seat doubles as an "add bot" button.
  onAddBot?: () => void;
};

// Seats around the fire, filled in this order: back centre first, then
// outwards, so a small group stands facing the camera.
const SEAT_ANGLES = [90, 60, 120, 32, 148, 4, 176, -24, 204, -50];
const SEAT_RADIUS = 1.85;

function seat(index: number) {
  const a = THREE.MathUtils.degToRad(SEAT_ANGLES[index % SEAT_ANGLES.length]);
  const r = SEAT_RADIUS + (index >= 8 ? 0.35 : 0);
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  // Face the fire: a dwarf's front is -Z.
  return { position: [x, 0, z] as [number, number, number], yaw: Math.atan2(x, z) };
}

export default function LobbyScene3D(props: LobbySceneProps) {
  const registry = useMemo(() => createLabelRegistry(), []);
  return (
    <div className="relative h-full w-full overflow-hidden">
      <Canvas
        shadows
        flat
        dpr={[1, 2]}
        camera={{ fov: 38, near: 0.1, far: 60, position: [0, 3.2, -7] }}
      >
        <color attach="background" args={["#0b0602"]} />
        <fog attach="fog" args={["#0b0602", 9, 20]} />
        <Suspense fallback={null}>
          <Scene {...props} registry={registry} />
        </Suspense>
      </Canvas>
      <SceneLabels {...props} registry={registry} />
    </div>
  );
}

const freeSeatCount = (props: LobbySceneProps) =>
  Math.max(0, Math.min(2, props.maxPlayers - props.players.length));

function Scene(props: LobbySceneProps & { registry: LabelRegistry }) {
  const assets = use(lobbySceneAssets());
  const particles = useMemo(() => createParticleSystem(), []);
  const { registry } = props;
  useFrame(({ camera, size }) => projectLabels(registry, camera, size.width, size.height));

  return (
    <>
      <CameraRig />
      <SceneLights />
      <LobbyBackdrop assets={assets} particles={particles} />

      {props.players.map((p, i) => (
        <SeatedDwarf key={p._id} player={p} index={i} particles={particles} />
      ))}
      {Array.from({ length: freeSeatCount(props) }, (_, i) => (
        <FreeSeatRing key={i} index={props.players.length + i} />
      ))}

      <Particles system={particles} />
    </>
  );
}

// Static scene (baked) + animated flames and lantern, a flickering fire light
// and embers drifting up.
export function LobbyBackdrop({
  assets,
  particles,
}: {
  assets: LobbySceneAssets;
  particles: ParticleSystem;
}) {
  const fire = useRef<THREE.PointLight>(null);
  const mixer = useMemo(() => {
    const m = assets.live.createMixer();
    const clip = assets.live.getAnimation("flicker");
    if (clip) assets.live.createAction(m, clip).play();
    return m;
  }, [assets]);
  const sparkAt = useMemo(() => new THREE.Vector3(0, 0.75, 0), []);
  const flameAt = useMemo(() => new THREE.Vector3(0, 0.12, 0), []);
  const flameDebt = useRef(0);

  useEffect(() => () => void mixer.stopAllAction(), [mixer]);

  useFrame((state, delta) => {
    mixer.update(delta);
    const t = state.clock.elapsedTime;
    if (fire.current)
      fire.current.intensity = 9 + Math.sin(t * 11) * 1.2 + Math.sin(t * 27.3) * 0.8;
    if (Math.random() < delta * 6) particles.burst("spark", sparkAt, 1);
    // A steady trickle of voxel flames licking up from the embers.
    flameDebt.current += delta * 26;
    while (flameDebt.current >= 1) {
      flameDebt.current -= 1;
      particles.burst("flame", flameAt, 1);
    }
  });

  return (
    <group>
      {assets.staticParts.map((part, i) => (
        <mesh key={i} geometry={part.geometry} material={part.material} castShadow receiveShadow />
      ))}
      <primitive object={assets.live.scene} />
      <pointLight
        ref={fire}
        position={[0, 0.55, 0]}
        color="#ff9b3d"
        intensity={9}
        distance={9}
        decay={1.6}
        castShadow
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.002}
      />
      <pointLight
        position={[1, 1.55, 2.45]}
        color="#ffcf6b"
        intensity={1.6}
        distance={3.5}
        decay={1.6}
      />
    </group>
  );
}

export function SceneLights() {
  return (
    <>
      <hemisphereLight args={["#6b7cff", "#2a1606", 0.35]} />
      <directionalLight position={[-4, 7, -3]} intensity={0.45} color="#9fb0ff" />
    </>
  );
}

// Fixed framing with a gentle sway following the pointer.
function CameraRig() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const target = useMemo(() => new THREE.Vector3(0, 0.75, 1.1), []);
  const base = useMemo(() => {
    // Pull back on narrow screens so the ring of dwarves still fits.
    const aspect = size.width / Math.max(1, size.height);
    const back = THREE.MathUtils.clamp(1.4 / aspect, 1.25, 2.1);
    return new THREE.Vector3(0, 3.1, -6.6).sub(target).multiplyScalar(back).add(target);
  }, [size.width, size.height, target]);

  useFrame((state) => {
    const p = state.pointer;
    camera.position.lerp(new THREE.Vector3(base.x - p.x * 0.7, base.y + p.y * 0.25, base.z), 0.05);
    camera.lookAt(target);
  });
  return null;
}

// One player: waves when they arrive, then idles by the fire.
function SeatedDwarf({
  player,
  index,
  particles,
}: {
  player: Player;
  index: number;
  particles: ParticleSystem;
}) {
  const { position, yaw } = seat(index);
  const [clip, setClip] = useState<DwarfClip>("wave");

  // Arrival: a puff of dust where they appear, then settle into idle.
  const [arrivedAt] = useState(() => new THREE.Vector3(position[0], 0.1, position[2]));
  useEffect(() => {
    particles.burst("dust", arrivedAt, 18);
    const id = setTimeout(() => setClip("idle"), 2600);
    return () => clearTimeout(id);
  }, [particles, arrivedAt]);

  return (
    <group position={position}>
      <DwarfModel avatarId={player.avatarId} clip={clip} rotation-y={yaw} />
    </group>
  );
}

const ringGeometry = new THREE.RingGeometry(0.34, 0.4, 24);

function FreeSeatRing({ index }: { index: number }) {
  const { position } = seat(index);
  const ring = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((state) => {
    if (ring.current)
      ring.current.opacity = 0.25 + Math.sin(state.clock.elapsedTime * 2 + index) * 0.12;
  });
  return (
    <mesh
      geometry={ringGeometry}
      rotation-x={-Math.PI / 2}
      position={[position[0], 0.02, position[2]]}
    >
      <meshBasicMaterial ref={ring} color="#e6cfa6" transparent depthWrite={false} />
    </mesh>
  );
}

// ---------- DOM labels over the canvas ----------

const LABEL_BASE = "pointer-events-auto absolute left-0 top-0 will-change-transform";
const OFFSCREEN = { transform: "translate(-9999px, -9999px)" };

function SceneLabels(props: LobbySceneProps & { registry: LabelRegistry }) {
  const [menuFor, setMenuFor] = useState<Id<"players"> | null>(null);
  const { registry, labels } = props;

  return (
    <div
      className="pointer-events-none absolute inset-0"
      style={{ fontFamily: "Monogram, monospace" }}
    >
      {props.players.map((p, i) => {
        const [x, , z] = seat(i).position;
        return (
          <PlayerTag
            key={p._id}
            anchorRef={(el) => registerLabel(registry, `p:${p._id}`, [x, 1.8, z], el)}
            player={p}
            isSelf={p._id === props.myPlayerId}
            canManage={props.isHost && p._id !== props.myPlayerId}
            menuOpen={menuFor === p._id}
            onToggleMenu={() => setMenuFor((cur) => (cur === p._id ? null : p._id))}
            labels={labels}
            onMakeHost={props.onMakeHost}
            onKick={props.onKick}
          />
        );
      })}
      {Array.from({ length: freeSeatCount(props) }, (_, i) => {
        const index = props.players.length + i;
        const [x, , z] = seat(index).position;
        const onAdd = i === 0 ? props.onAddBot : undefined;
        return (
          <div
            key={`free-${i}`}
            ref={(el) => registerLabel(registry, `free:${i}`, [x, 0.5, z], el)}
            className={LABEL_BASE}
            style={OFFSCREEN}
          >
            {onAdd ? (
              <button
                type="button"
                onClick={onAdd}
                className="cursor-pointer whitespace-nowrap rounded-[3px] border-2 border-dashed border-[#a3703c] bg-[#0b0602]/70 px-2 pb-1 pt-0.5 text-[16px] text-[#e6cfa6] hover:border-[#f2b51f] hover:text-[#f2b51f]"
              >
                + {labels.addBot}
              </button>
            ) : (
              <span className="pointer-events-none whitespace-nowrap text-[16px] text-[#c9ad85]">
                {labels.freeSeat}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PlayerTag({
  anchorRef,
  player,
  isSelf,
  canManage,
  menuOpen,
  onToggleMenu,
  labels,
  onMakeHost,
  onKick,
}: {
  anchorRef: (el: HTMLDivElement | null) => void;
  player: Player;
  isSelf: boolean;
  canManage: boolean;
  menuOpen: boolean;
  onToggleMenu: () => void;
  labels: LobbySceneProps["labels"];
  onMakeHost: (id: Id<"players">) => void;
  onKick: (id: Id<"players">) => void;
}) {
  const [confirm, setConfirm] = useState<"host" | "kick" | null>(null);
  const act = (kind: "host" | "kick") => {
    if (confirm !== kind) return setConfirm(kind);
    setConfirm(null);
    onToggleMenu();
    if (kind === "host") onMakeHost(player._id);
    else onKick(player._id);
  };

  return (
    <div ref={anchorRef} className={`${LABEL_BASE} z-10`} style={OFFSCREEN}>
      <div className="flex select-none flex-col-reverse items-center gap-1">
        <button
          type="button"
          disabled={!canManage}
          onClick={() => {
            setConfirm(null);
            onToggleMenu();
          }}
          aria-expanded={canManage ? menuOpen : undefined}
          className={`flex items-center gap-1.5 whitespace-nowrap rounded-[3px] border-2 border-[#0b0602] px-2 pb-1 pt-0.5 text-[20px] leading-none ${
            isSelf ? "bg-[#f2b51f] text-[#1c1007]" : "bg-[#0b0602]/80 text-[#f3e3c3]"
          } ${canManage ? "cursor-pointer hover:bg-[#2a180a]" : "cursor-default"}`}
        >
          {player.isHost && (
            <svg
              viewBox="0 0 16 16"
              width="14"
              height="14"
              shapeRendering="crispEdges"
              role="img"
              aria-label={labels.host}
            >
              <path
                fill={isSelf ? "#1c1007" : "#f2b51f"}
                d="M2 5h2v2H2zM7 3h2v2H7zM12 5h2v2h-2zM2 7h12v5H2zM2 13h12v2H2z"
              />
            </svg>
          )}
          {player.nickname}
          {player.isBot && (
            <span className="rounded-[2px] bg-[#5b4bb0] px-1 pb-0.5 text-[14px] leading-none text-[#f3e3c3]">
              {labels.bot}
            </span>
          )}
        </button>
        {menuOpen && canManage && (
          <div className="flex flex-col gap-1.5 whitespace-nowrap rounded-[4px] border-2 border-[#0b0602] bg-[#1c1007] p-2 shadow-[inset_0_0_0_2px_#6b4220,0_4px_0_#0b0602]">
            <button
              type="button"
              className="mine-btn mine-btn-wood text-[18px]"
              onClick={() => act("host")}
            >
              {confirm === "host" ? labels.confirm : labels.makeHost}
            </button>
            <button
              type="button"
              className="mine-btn mine-btn-red text-[18px]"
              onClick={() => act("kick")}
            >
              {confirm === "kick" ? labels.confirm : labels.kick}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
