// HTML labels that follow points in a 3D scene. The labels are ordinary DOM in
// the page's own React tree (so they get context, focus and screen readers);
// a component inside the Canvas projects each anchor every frame and moves its
// element. This replaces drei's <Html>, which creates a separate React root per
// label and, with React 19, unmounts it mid-render ("removeChild" errors).

import * as THREE from "three";

type Anchor = { position: THREE.Vector3; el: HTMLElement };
export type LabelRegistry = Map<string, Anchor>;

export const createLabelRegistry = (): LabelRegistry => new Map();

// Ref callback body: track the element for `id` at a world position.
export function registerLabel(
  registry: LabelRegistry,
  id: string,
  position: [number, number, number],
  el: HTMLElement | null,
) {
  if (el) registry.set(id, { position: new THREE.Vector3(...position), el });
  else registry.delete(id);
}

const projected = new THREE.Vector3();

// Place every label over its anchor, bottom-centre on the projected point.
export function projectLabels(
  registry: LabelRegistry,
  camera: THREE.Camera,
  width: number,
  height: number,
) {
  for (const { position, el } of registry.values()) {
    projected.copy(position).project(camera);
    const x = (projected.x * 0.5 + 0.5) * width;
    const y = (-projected.y * 0.5 + 0.5) * height;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    el.style.visibility = projected.z < 1 ? "visible" : "hidden";
  }
}
