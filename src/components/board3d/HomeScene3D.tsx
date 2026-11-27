// Home page backdrop: the lobby's campfire with a few dwarves busy around it
// and a camera that slowly sways, so the first screen already shows the game.

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, use, useMemo } from "react";
import * as THREE from "three";
import { DwarfModel, type DwarfClip } from "./DwarfModel.js";
import { LobbyBackdrop, SceneLights } from "./LobbyScene3D.js";
import { lobbySceneAssets } from "./models.js";
import { Particles } from "./Particles.js";
import { createParticleSystem } from "./particleSystem.js";

const CAST: { avatarId: number; clip: DwarfClip; angle: number }[] = [
  { avatarId: 1, clip: "idle", angle: 130 },
  { avatarId: 4, clip: "idle", angle: 85 },
  { avatarId: 2, clip: "wave", angle: 45 },
  { avatarId: 6, clip: "idle", angle: 175 },
];

function Cast() {
  return (
    <>
      {CAST.map(({ avatarId, clip, angle }) => {
        const a = THREE.MathUtils.degToRad(angle);
        const x = Math.cos(a) * 1.9;
        const z = Math.sin(a) * 1.9;
        return (
          <DwarfModel
            key={avatarId}
            avatarId={avatarId}
            clip={clip}
            position={[x, 0, z]}
            rotation-y={Math.atan2(x, z)}
          />
        );
      })}
    </>
  );
}

function SwayingCamera() {
  // On wide screens the page's form column covers the left; look past the fire
  // so it sits in the right half (from the front, world +X is screen-left).
  const wide = useThree((st) => st.size.width / Math.max(1, st.size.height) > 1.2);
  const target = useMemo(() => new THREE.Vector3(wide ? 2.6 : 0, 0.9, 1.2), [wide]);
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime;
    const azimuth = Math.sin(t * 0.07) * 0.45;
    const radius = 9.5;
    camera.position.set(
      target.x + Math.sin(azimuth) * radius,
      3.6 + Math.sin(t * 0.11) * 0.3,
      target.z - Math.cos(azimuth) * radius,
    );
    camera.lookAt(target);
  });
  return null;
}

function Scene() {
  const assets = use(lobbySceneAssets());
  const particles = useMemo(() => createParticleSystem(), []);
  return (
    <>
      <SwayingCamera />
      <SceneLights />
      <LobbyBackdrop assets={assets} particles={particles} />
      <Cast />
      <Particles system={particles} />
    </>
  );
}

export default function HomeScene3D() {
  return (
    <Canvas
      shadows
      flat
      dpr={[1, 1.5]}
      camera={{ fov: 38, near: 0.1, far: 60, position: [0, 3.6, -8] }}
    >
      <color attach="background" args={["#0b0602"]} />
      <fog attach="fog" args={["#0b0602", 11, 22]} />
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
    </Canvas>
  );
}
