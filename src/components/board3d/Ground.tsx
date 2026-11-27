import { useCursor } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BOARD_BOUNDS, cellKey } from "../../lib/board.js";
import { WALL_TOP, type BoardAssets } from "./models.js";
import { BOARD_D, BOARD_W, CLICK_DRAG_TOLERANCE, cellPosition } from "./space.js";

type Cell = { x: number; y: number; key: string };

function allCells(): Cell[] {
  const cells: Cell[] = [];
  for (let y = BOARD_BOUNDS.minY; y <= BOARD_BOUNDS.maxY; y++)
    for (let x = BOARD_BOUNDS.minX; x <= BOARD_BOUNDS.maxX; x++)
      cells.push({ x, y, key: cellKey(x, y) });
  return cells;
}
const CELLS = allCells();

// Box for an undug cell: sides show the top 7/16 of the dirt-side texture so
// they line up with the walls of dug tiles next to them.
function undugGeometry() {
  const g = new THREE.BoxGeometry(0.97, WALL_TOP, 0.97);
  g.translate(0, WALL_TOP / 2, 0);
  const uv = g.getAttribute("uv");
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z; 4 verts each.
  for (let face = 0; face < 6; face++) {
    for (let i = face * 4; i < face * 4 + 4; i++) {
      const v = uv.getY(i);
      // v = 1 is the top row of the image (flipY textures, see parseBBModel).
      uv.setY(i, face === 2 || face === 3 ? v : 1 - (1 - v) * (7 / 16));
    }
  }
  uv.needsUpdate = true;
  return g;
}

type Props = {
  assets: BoardAssets;
  occupied: Set<string>;
  placeable: Set<string>;
  placing: boolean;
  hoverKey: string | null;
  onHover: (key: string | null) => void;
  onPlace: (x: number, y: number) => void;
};

// The solid rock the mine is dug into: a base slab plus one block per undug cell,
// with glowing markers on cells the selected card can go to.
export function Ground({
  assets,
  occupied,
  placeable,
  placing,
  hoverKey,
  onHover,
  onPlace,
}: Props) {
  const blocks = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => undugGeometry(), []);
  const materials = useMemo(() => {
    const top = assets.textureByName("dirt_top");
    const side = assets.textureByName("dirt_side");
    const bottom = assets.textureByName("floor");
    const mk = (map: THREE.Texture | null) =>
      new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 });
    const s = mk(side);
    return [s, s, mk(top), mk(bottom), s, s];
  }, [assets]);

  useCursor(placing && hoverKey !== null && placeable.has(hoverKey));

  const empty = useMemo(() => CELLS.filter((c) => !occupied.has(c.key)), [occupied]);

  useLayoutEffect(() => {
    const mesh = blocks.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const rot = new THREE.Matrix4();
    empty.forEach((c, i) => {
      const [x, , z] = cellPosition(c.x, c.y);
      // Per-cell quarter turn and slight height jitter hide texture repetition.
      const hash = Math.abs((c.x * 73856093) ^ (c.y * 19349663));
      const h = 1 + ((hash % 5) - 2) * 0.012;
      rot.makeRotationY(((hash >> 3) % 4) * (Math.PI / 2));
      m.makeScale(1, h, 1).premultiply(rot).setPosition(x, 0, z);
      mesh.setMatrixAt(i, m);
    });
    mesh.count = empty.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [empty]);

  const markers = placing ? empty.filter((c) => placeable.has(c.key)) : [];

  return (
    <group>
      {/* base slab */}
      <mesh position={[0, -0.25, 0]} receiveShadow>
        <boxGeometry args={[BOARD_W + 0.3, 0.5, BOARD_D + 0.3]} />
        <meshStandardMaterial color="#2c1a0a" roughness={1} />
      </mesh>
      <instancedMesh
        ref={blocks}
        args={[geometry, materials, CELLS.length]}
        castShadow
        receiveShadow
        onPointerMove={(e) => {
          if (e.instanceId === undefined) return;
          e.stopPropagation();
          onHover(empty[e.instanceId]?.key ?? null);
        }}
        onPointerOut={() => onHover(null)}
        onClick={(e) => {
          if (e.instanceId === undefined || e.delta > CLICK_DRAG_TOLERANCE) return;
          const cell = empty[e.instanceId];
          if (cell && placing && placeable.has(cell.key)) {
            e.stopPropagation();
            onPlace(cell.x, cell.y);
          }
        }}
      />
      {markers.map((c) => (
        <PlaceMarker key={c.key} position={cellPosition(c.x, c.y)} hovered={hoverKey === c.key} />
      ))}
    </group>
  );
}

const markerGeometry = new THREE.PlaneGeometry(0.86, 0.86);
const frameGeometry = new THREE.RingGeometry(0.6, 0.66, 4, 1, Math.PI / 4);

function PlaceMarker({
  position,
  hovered,
}: {
  position: [number, number, number];
  hovered: boolean;
}) {
  const fill = useRef<THREE.MeshBasicMaterial>(null);
  const frame = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pulse = 0.5 + Math.sin(t * 4 + position[0] * 0.7 + position[2] * 0.5) * 0.5;
    if (fill.current) fill.current.opacity = hovered ? 0.5 : 0.12 + pulse * 0.12;
    if (frame.current) frame.current.opacity = hovered ? 1 : 0.45 + pulse * 0.4;
  });
  return (
    <group position={[position[0], WALL_TOP + 0.012, position[2]]} rotation-x={-Math.PI / 2}>
      <mesh geometry={markerGeometry} raycast={() => null}>
        <meshBasicMaterial
          ref={fill}
          color="#4ade80"
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={frameGeometry} raycast={() => null}>
        <meshBasicMaterial
          ref={frame}
          color="#86efac"
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
