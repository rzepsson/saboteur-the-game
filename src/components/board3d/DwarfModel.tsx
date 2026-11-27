// A playable dwarf from src/assets/models/dwarves/dwarf_<id>.bbmodel, playing
// one of its Blockbench clips: idle, wave, cheer, dig or sad.

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { BBModel } from "three-blockbench";
import { loadDwarf } from "./models.js";

export type DwarfClip = "idle" | "wave" | "cheer" | "dig" | "sad";

type Props = {
  avatarId: number;
  clip?: DwarfClip;
  // Freeze on this clip time instead of playing (portraits).
  pose?: number;
  onLoaded?: () => void;
} & Omit<React.ComponentProps<"group">, "children">;

export function DwarfModel({ avatarId, clip = "idle", pose, onLoaded, ...groupProps }: Props) {
  const [model, setModel] = useState<BBModel | null>(null);
  const mixer = useRef<THREE.AnimationMixer | null>(null);

  useEffect(() => {
    let alive = true;
    let loaded: BBModel | null = null;
    void loadDwarf(avatarId).then((m) => {
      loaded = m;
      if (alive) setModel(m);
    });
    return () => {
      alive = false;
      loaded?.dispose();
    };
  }, [avatarId]);

  useEffect(() => {
    if (!model) return;
    const m = model.createMixer();
    const animation = model.getAnimation(clip);
    if (animation) {
      const action = model.createAction(m, animation);
      if (clip === "sad") {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      action.play();
      // Desynchronise identical dwarves standing side by side.
      if (pose === undefined) m.setTime(Math.random() * animation.duration);
      else m.setTime(pose);
    }
    mixer.current = m;
    onLoaded?.();
    return () => {
      m.stopAllAction();
      mixer.current = null;
    };
  }, [model, clip, pose, onLoaded]);

  useFrame((_, delta) => {
    if (pose === undefined) mixer.current?.update(delta);
  });

  return <group {...groupProps}>{model && <primitive object={model.scene} />}</group>;
}
