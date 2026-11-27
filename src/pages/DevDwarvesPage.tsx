// Dev-only: the eight dwarves. Without params a lineup playing every clip;
// with ?portrait=<id> a transparent head-and-shoulders shot used to render the
// avatar PNGs (document.title becomes "ready" once it has drawn).

import { Canvas, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useState } from "react";
import * as THREE from "three";
import { DwarfModel, type DwarfClip } from "../components/board3d/DwarfModel.js";

const CLIPS: DwarfClip[] = ["idle", "wave", "cheer", "dig", "sad", "idle", "wave", "cheer"];

function PortraitCamera() {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const target = new THREE.Vector3(0, 0.98, 0);
    const dir = new THREE.Vector3(0.42, 0.2, 1).normalize();
    camera.position.copy(target).addScaledVector(dir, 2.9);
    camera.lookAt(target);
  }, [camera]);
  return null;
}

function PortraitLights() {
  return (
    <>
      <hemisphereLight args={["#ffe6c4", "#3a2410", 1.1]} />
      <directionalLight position={[2, 3, 3]} intensity={1.6} color="#ffe2b8" />
      <directionalLight position={[-3, 2, -2]} intensity={0.9} color="#ffb259" />
    </>
  );
}

function Portrait({ id }: { id: number }) {
  const [frames, setFrames] = useState(0);
  const onLoaded = useCallback(() => setFrames(1), []);
  useEffect(() => {
    if (!frames) return;
    // Two frames after load so textures have uploaded.
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(() => (document.title = "ready")),
    );
    return () => cancelAnimationFrame(raf);
  }, [frames]);
  return (
    <div style={{ width: 512, height: 512 }}>
      <Canvas
        flat
        gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}
        camera={{ fov: 22 }}
      >
        <PortraitCamera />
        <PortraitLights />
        <DwarfModel avatarId={id} pose={0} rotation-y={Math.PI} onLoaded={onLoaded} />
      </Canvas>
    </div>
  );
}

export default function DevDwarvesPage() {
  const params = new URLSearchParams(window.location.search);
  const portrait = Number(params.get("portrait"));
  if (portrait) return <Portrait id={portrait} />;

  return (
    <div className="fixed inset-0 z-50 bg-[#140a02]">
      <Canvas shadows flat camera={{ fov: 30, position: [0, 2.2, 9] }}>
        <PortraitLights />
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[20, 6]} />
          <meshStandardMaterial color="#3a230f" />
        </mesh>
        {CLIPS.map((clip, i) => (
          <DwarfModel
            key={i}
            avatarId={i + 1}
            clip={clip}
            position={[(i - 3.5) * 1.6, 0, 0]}
            rotation-y={Math.PI}
          />
        ))}
      </Canvas>
    </div>
  );
}
