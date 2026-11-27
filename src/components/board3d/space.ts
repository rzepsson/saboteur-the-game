import * as THREE from "three";
import { BOARD_BOUNDS } from "../../lib/board.js";

// Board cell (x, y) → world position. One cell is one world unit; board y grows
// towards the camera (+Z), matching the 2D layout where y grows downwards.
const CX = (BOARD_BOUNDS.minX + BOARD_BOUNDS.maxX) / 2;
const CZ = (BOARD_BOUNDS.minY + BOARD_BOUNDS.maxY) / 2;

export const BOARD_W = BOARD_BOUNDS.maxX - BOARD_BOUNDS.minX + 1;
export const BOARD_D = BOARD_BOUNDS.maxY - BOARD_BOUNDS.minY + 1;

export function cellToWorld(x: number, y: number, height = 0): THREE.Vector3 {
  return new THREE.Vector3(x - CX, height, y - CZ);
}

export function cellPosition(x: number, y: number): [number, number, number] {
  return [x - CX, 0, y - CZ];
}

// Ignore clicks that were really the end of a camera drag.
export const CLICK_DRAG_TOLERANCE = 6;

export const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export const easeOutBounce = (t: number) => {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
};
