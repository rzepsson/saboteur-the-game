import { useCursor } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { tileParts, WALL_TOP, type BakedPart, type BoardAssets } from "./models.js";
import { CLICK_DRAG_TOLERANCE, easeOutBounce } from "./space.js";

export function BakedMeshes({
  parts,
  ghost,
  assets,
}: {
  parts: BakedPart[];
  ghost?: boolean;
  assets?: BoardAssets;
}) {
  return (
    <>
      {parts.map((part, i) => (
        <mesh
          key={i}
          geometry={part.geometry}
          material={ghost && assets ? assets.ghostMaterial(part.material) : part.material}
          castShadow={!ghost}
          receiveShadow={!ghost}
        />
      ))}
    </>
  );
}

const removableMaterial = new THREE.MeshBasicMaterial({
  color: "#ef4444",
  transparent: true,
  opacity: 0.25,
  depthWrite: false,
});
const removableHoverMaterial = new THREE.MeshBasicMaterial({
  color: "#ff6b6b",
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
});
const plane = new THREE.PlaneGeometry(0.96, 0.96);

type TileProps = {
  assets: BoardAssets;
  subtype: string;
  flipped: boolean;
  position: [number, number, number];
  dropDelay: number;
  removable: boolean;
  onRemove: () => void;
  children?: React.ReactNode;
};

// One placed card: drops onto the board when it first appears, wobbles and
// glows red when it can be blown up with a rockfall card.
export function Tile({
  assets,
  subtype,
  flipped,
  position,
  dropDelay,
  removable,
  onRemove,
  children,
}: TileProps) {
  const group = useRef<THREE.Group>(null);
  const age = useRef(-dropDelay);
  const [hovered, setHovered] = useState(false);
  useCursor(removable && hovered);
  const parts = useMemo(() => tileParts(assets, subtype, flipped), [assets, subtype, flipped]);

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    age.current += delta;
    const t = Math.min(1, Math.max(0, age.current / 0.45));
    g.visible = age.current > 0;
    g.position.y = (1 - easeOutBounce(t)) * 1.6;
    const shake = removable && hovered ? Math.sin(state.clock.elapsedTime * 50) * 0.015 : 0;
    g.position.x = position[0] + shake;
    g.rotation.z = shake * 2;
  });

  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > CLICK_DRAG_TOLERANCE || !removable) return;
    onRemove();
  };

  return (
    <group ref={group} position={position} visible={false}>
      <group
        onClick={click}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        <BakedMeshes parts={parts} />
      </group>
      {removable && (
        <mesh
          geometry={plane}
          material={hovered ? removableHoverMaterial : removableMaterial}
          rotation-x={-Math.PI / 2}
          position-y={WALL_TOP + 0.01}
          raycast={() => null}
        />
      )}
      {children}
    </group>
  );
}

// Translucent preview of the selected card hovering over the cell under the
// pointer. Spins half a turn when the card is flipped.
export function GhostTile({
  assets,
  subtype,
  flipped,
  position,
}: {
  assets: BoardAssets;
  subtype: string;
  flipped: boolean;
  position: [number, number, number];
}) {
  const group = useRef<THREE.Group>(null);
  const spin = useRef({ from: 0, at: -1 });
  const lastFlipped = useRef(flipped);
  // Always render the unflipped shape and rotate it, so the flip animates.
  const parts = useMemo(() => tileParts(assets, subtype, false), [assets, subtype]);

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    if (lastFlipped.current !== flipped) {
      lastFlipped.current = flipped;
      spin.current = { from: g.rotation.y, at: state.clock.elapsedTime };
    }
    const target = flipped ? Math.PI : 0;
    const t =
      spin.current.at < 0 ? 1 : Math.min(1, (state.clock.elapsedTime - spin.current.at) / 0.3);
    g.rotation.y = spin.current.from + (target - spin.current.from) * (1 - Math.pow(1 - t, 3));
    g.position.set(position[0], 0.18 + Math.sin(state.clock.elapsedTime * 4) * 0.04, position[2]);
  });

  return (
    <group ref={group} position={position} rotation-y={flipped ? Math.PI : 0}>
      <group raycast={() => null}>
        {parts.map((part, i) => (
          <mesh
            key={i}
            geometry={part.geometry}
            material={assets.ghostMaterial(part.material)}
            raycast={() => null}
          />
        ))}
      </group>
    </group>
  );
}
