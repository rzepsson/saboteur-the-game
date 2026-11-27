// Loads the Blockbench models that make up the 3D board and turns them into
// render-ready pieces.
//
// Models live in src/assets/models/*.bbmodel and are imported as raw JSON, so
// saving a model in Blockbench hot-reloads the board in `vp dev`.
//
// - tunnel_tile.bbmodel is static. Every card shape is the same model with some
//   groups hidden (see TILE_GROUPS), so each shape is baked once into a handful of
//   merged meshes (one per material) and shared by every tile on the board.
// - start.bbmodel / goal.bbmodel carry animations, so each board piece parses
//   its own live instance and plays clips through an AnimationMixer.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BBModelLoader, type BBModel } from "three-blockbench";
import tileSource from "../../assets/models/tunnel_tile.bbmodel?raw";
import startSource from "../../assets/models/start.bbmodel?raw";
import goalSource from "../../assets/models/goal.bbmodel?raw";
import { getEdges, isConnected, type Edges } from "../../lib/cards.js";

// Group names in tunnel_tile.bbmodel that the board toggles per card.
const TILE_GROUPS = {
  wall: { top: "wall_n", right: "wall_e", bottom: "wall_s", left: "wall_w" },
  beam: { top: "beam_n", right: "beam_e", bottom: "beam_s", left: "beam_w" },
  plug: "plug",
} as const;

// Board units: one card is 1×1. Heights in the same units (Blockbench px / 16).
export const WALL_TOP = 7 / 16;
export const FLOOR_TOP = 2 / 16;

export type BakedPart = { geometry: THREE.BufferGeometry; material: THREE.Material };

export type BoardAssets = {
  tileVariant: (edges: Edges, connected: boolean) => BakedPart[];
  ghostMaterial: (material: THREE.Material) => THREE.Material;
  textureByName: (name: string) => THREE.Texture | null;
  createStart: () => Promise<BBModel>;
  createGoal: () => Promise<BBModel>;
};

const loader = new BBModelLoader(undefined, { unitScale: 1 / 16 });

// Parses a .bbmodel source. three-blockbench 0.1.0 builds UVs for flipY = true
// textures (v = 1 - y / height) but configures its textures with flipY = false,
// which mirrors every texture vertically; flip them back here.
export async function parseBBModel(source: string): Promise<BBModel> {
  const model = await loader.parseAsync(source);
  for (const texture of model.textures.values()) {
    texture.flipY = true;
    texture.needsUpdate = true;
  }
  // Elements with light_emission get a plain white emissive and no emissive
  // map, which burns them out to flat white; glow with the texture instead.
  for (const material of model.materials) {
    if (
      material instanceof THREE.MeshStandardMaterial &&
      material.emissiveIntensity > 0 &&
      material.emissive.getHex() !== 0 &&
      !material.emissiveMap &&
      material.map
    ) {
      material.emissiveMap = material.map;
      material.needsUpdate = true;
    }
  }
  return model;
}

type OutlinerNode = string | { uuid: string; children?: OutlinerNode[] };

// element uuid → names of every group it sits inside.
function elementGroupNames(model: BBModel): Map<string, string[]> {
  const doc = model.document as unknown as {
    outliner?: OutlinerNode[];
    groups?: { uuid: string; name: string }[];
  };
  const groupName = new Map((doc.groups ?? []).map((g) => [g.uuid, g.name]));
  const result = new Map<string, string[]>();
  const visit = (nodes: OutlinerNode[] | undefined, path: string[]) => {
    for (const node of nodes ?? []) {
      if (typeof node === "string") result.set(node, path);
      else visit(node.children, [...path, groupName.get(node.uuid) ?? node.uuid]);
    }
  };
  visit(doc.outliner, []);
  return result;
}

// Bakes the posed, skinned element meshes of `model` into static geometry,
// skipping elements inside any hidden group, merged per material.
function bake(model: BBModel, hidden: Set<string>, groupsOf: Map<string, string[]>): BakedPart[] {
  model.scene.updateMatrixWorld(true);
  const byMaterial = new Map<number, THREE.BufferGeometry[]>();
  const v = new THREE.Vector3();

  for (const [uuid, mesh] of model.elements) {
    if (!mesh.visible) continue;
    if ((groupsOf.get(uuid) ?? []).some((g) => hidden.has(g))) continue;

    const src = mesh.geometry;
    const pos = src.getAttribute("position");
    const baked = new THREE.BufferGeometry();
    const out = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      mesh.applyBoneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      out.set([v.x, v.y, v.z], i * 3);
    }
    baked.setAttribute("position", new THREE.BufferAttribute(out, 3));
    baked.setAttribute("uv", src.getAttribute("uv").clone());
    if (src.index) baked.setIndex(src.index.clone());

    const groups = src.groups.length
      ? src.groups
      : [{ start: 0, count: src.index?.count ?? pos.count, materialIndex: 0 }];
    for (const g of groups) {
      const part = baked.clone();
      if (part.index) {
        const idx = part.index.array.slice(g.start, g.start + g.count);
        part.setIndex(Array.from(idx));
      } else {
        part.setDrawRange(g.start, g.count);
      }
      const nonIndexed = part.toNonIndexed();
      nonIndexed.computeVertexNormals();
      const key = g.materialIndex ?? 0;
      const list = byMaterial.get(key) ?? [];
      list.push(nonIndexed);
      byMaterial.set(key, list);
    }
  }

  const materials = model.materials;
  const parts: BakedPart[] = [];
  for (const [index, geometries] of byMaterial) {
    const merged = mergeGeometries(geometries, false);
    if (!merged) continue;
    merged.computeBoundingSphere();
    parts.push({ geometry: merged, material: materials[index] ?? materials[0] });
  }
  return parts;
}

async function loadBoardAssets(): Promise<BoardAssets> {
  const tile = await parseBBModel(tileSource);
  const groupsOf = elementGroupNames(tile);
  const variants = new Map<string, BakedPart[]>();
  const ghosts = new Map<THREE.Material, THREE.Material>();

  for (const material of tile.materials) {
    material.side = THREE.FrontSide;
  }

  const textureByName = (name: string) => {
    const doc = tile.document as unknown as { textures?: { uuid: string; name: string }[] };
    const entry = doc.textures?.find((t) => t.name === name);
    return entry ? (tile.textures.get(entry.uuid) ?? null) : null;
  };

  return {
    tileVariant(edges, connected) {
      const key = `${+edges.top}${+edges.right}${+edges.bottom}${+edges.left}${+connected}`;
      let parts = variants.get(key);
      if (!parts) {
        const hidden = new Set<string>();
        for (const side of ["top", "right", "bottom", "left"] as const) {
          hidden.add(edges[side] ? TILE_GROUPS.wall[side] : TILE_GROUPS.beam[side]);
        }
        if (connected) hidden.add(TILE_GROUPS.plug);
        parts = bake(tile, hidden, groupsOf);
        variants.set(key, parts);
      }
      return parts;
    },
    ghostMaterial(material) {
      let ghost = ghosts.get(material);
      if (!ghost) {
        ghost = material.clone();
        ghost.transparent = true;
        ghost.opacity = 0.6;
        ghost.depthWrite = false;
        ghosts.set(material, ghost);
      }
      return ghost;
    },
    textureByName,
    createStart: () => parseBBModel(startSource),
    createGoal: () => parseBBModel(goalSource),
  };
}

let assetsPromise: Promise<BoardAssets> | null = null;

export function boardAssets(): Promise<BoardAssets> {
  assetsPromise ??= loadBoardAssets();
  return assetsPromise;
}

// Shows/hides a named Blockbench group on a live model instance. Elements are
// direct children of the scene, so visibility is applied per element.
export function setGroupVisible(model: BBModel, group: string, visible: boolean) {
  const groupsOf = groupNamesCache.get(model) ?? elementGroupNames(model);
  groupNamesCache.set(model, groupsOf);
  for (const [uuid, mesh] of model.elements) {
    if ((groupsOf.get(uuid) ?? []).includes(group)) mesh.visible = visible;
  }
}

// Meshes inside a named group, e.g. to fade the goal hatch.
export function groupMeshes(model: BBModel, group: string): THREE.Mesh[] {
  const groupsOf = groupNamesCache.get(model) ?? elementGroupNames(model);
  groupNamesCache.set(model, groupsOf);
  return [...model.elements]
    .filter(([uuid]) => (groupsOf.get(uuid) ?? []).includes(group))
    .map(([, mesh]) => mesh);
}

const groupNamesCache = new WeakMap<BBModel, Map<string, string[]>>();

const ALL_OPEN: Edges = { top: true, right: true, bottom: true, left: true };

// Baked meshes for a card on the board. Start and goal cards sit on an
// all-open tile with their own props on top.
export function tileParts(assets: BoardAssets, subtype: string, flipped: boolean): BakedPart[] {
  if (subtype === "start" || subtype.startsWith("goal_")) return assets.tileVariant(ALL_OPEN, true);
  return assets.tileVariant(getEdges(subtype, flipped), isConnected(subtype));
}

// Eases material opacity towards `target` (used per frame for the goal hatch).
export function fadeMaterials(materials: THREE.Material[], target: number, delta: number) {
  for (const m of materials) {
    m.opacity += (target - m.opacity) * Math.min(1, delta * 6);
    m.depthWrite = m.opacity > 0.99;
  }
}

// ---------- dwarves (src/assets/models/dwarves/dwarf_<avatarId>.bbmodel) ----------

const sources = import.meta.glob<string>("../../assets/models/dwarves/*.bbmodel", {
  query: "?raw",
  import: "default",
});

export async function loadDwarf(avatarId: number): Promise<BBModel> {
  const key = `../../assets/models/dwarves/dwarf_${avatarId}.bbmodel`;
  const load = sources[key] ?? sources["../../assets/models/dwarves/dwarf_1.bbmodel"];
  const model = await parseBBModel(await load());
  model.scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });
  return model;
}

// ---------- lobby scene (src/assets/models/lobby.bbmodel) ----------

export type LobbySceneAssets = {
  // Everything that never moves, merged per material.
  staticParts: BakedPart[];
  // The live model with only its animated groups left visible.
  live: BBModel;
};

// Groups in lobby.bbmodel that the "flicker" clip moves.
const LOBBY_ANIMATED = ["flames", "lp_lantern"];

export async function loadLobbyScene(): Promise<LobbySceneAssets> {
  const { default: source } = await import("../../assets/models/lobby.bbmodel?raw");
  const live = await parseBBModel(source);
  const groupsOf = elementGroupNames(live);
  const animated = (uuid: string) =>
    (groupsOf.get(uuid) ?? []).some((g) => LOBBY_ANIMATED.includes(g));
  const staticParts = bake(live, new Set(LOBBY_ANIMATED), groupsOf);
  for (const [uuid, mesh] of live.elements) {
    mesh.visible = animated(uuid);
    mesh.frustumCulled = false;
  }
  return { staticParts, live };
}

let lobbyScenePromise: Promise<LobbySceneAssets> | null = null;

// Shared by the home page and the lobby, so it loads once per visit.
export function lobbySceneAssets(): Promise<LobbySceneAssets> {
  lobbyScenePromise ??= loadLobbyScene();
  return lobbyScenePromise;
}
