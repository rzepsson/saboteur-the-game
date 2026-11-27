// Regenerates the starting point of the models; running it OVERWRITES any
// hand edits made in Blockbench. Run from the repo root:
//   node scripts/models/gen-board-models.mjs src/assets/models
// Generates the starter Blockbench models (format 5.0, free) for the 3D board,
// with procedurally painted 32x32 pixel-art textures embedded as data URLs.
// Usage: node gen-models.mjs <outDir> [<mirrorDir>]
import { deflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const [outDir, mirrorDir] = process.argv.slice(2);

// ---------- PNG ----------
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, px) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const [r, g, b, a = 255] = px[y * w + x];
      const o = y * (w * 4 + 1) + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- painting ----------
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hex = (h) => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
const S = 32;
function canvas() {
  return Array.from({ length: S * S }, () => [0, 0, 0, 255]);
}
function set(px, x, y, c) {
  if (x < 0 || y < 0 || x >= S || y >= S) return;
  px[y * S + x] = Array.isArray(c) ? c : hex(c);
}
function pick(palette, r, weights) {
  const v = r();
  let acc = 0;
  for (let k = 0; k < palette.length; k++) {
    acc += weights[k];
    if (v < acc) return palette[k];
  }
  return palette[palette.length - 1];
}
function blob(px, cx, cy, rad, colors) {
  for (let y = -rad; y <= rad; y++)
    for (let x = -rad; x <= rad; x++) {
      const d = Math.hypot(x, y);
      if (d > rad + 0.2) continue;
      const c = y < 0 && x < 0 ? colors[0] : d > rad - 0.8 ? colors[2] : colors[1];
      set(px, (cx + x + S) % S, (cy + y + S) % S, c);
    }
}

const TEX = {};

// Smooth tileable value noise in 0..1 (cell = period in px, must divide S).
function valueNoise(r, cell) {
  const n = S / cell;
  const grid = Array.from({ length: n * n }, () => r());
  const at = (gx, gy) => grid[((gy + n) % n) * n + ((gx + n) % n)];
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const gx = Math.floor(x / cell);
    const gy = Math.floor(y / cell);
    const fx = smooth((x % cell) / cell);
    const fy = smooth((y % cell) / cell);
    const a = at(gx, gy) * (1 - fx) + at(gx + 1, gy) * fx;
    const b = at(gx, gy + 1) * (1 - fx) + at(gx + 1, gy + 1) * fx;
    return a * (1 - fy) + b * fy;
  };
}

function pebble(px, r, x, y) {
  const w = 1 + Math.floor(r() * 2);
  const h = 1 + Math.floor(r() * 2);
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++)
      set(px, (x + dx) % S, (y + dy) % S, dy === 0 && dx === 0 ? "#9a8b76" : "#76675a");
  set(px, (x + w) % S, (y + h) % S, "#4a3020");
}

TEX.dirt_top = () => {
  const r = rng(11);
  const px = canvas();
  const big = valueNoise(r, 16);
  const mid = valueNoise(r, 8);
  const pal = ["#6f4521", "#7d4f27", "#8a5a2d", "#976535", "#a3703c"];
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const v = big(x, y) * 0.55 + mid(x, y) * 0.3 + r() * 0.15;
      set(px, x, y, pal[Math.min(pal.length - 1, Math.floor(v * pal.length))]);
    }
  for (let i = 0; i < 4; i++) pebble(px, r, Math.floor(r() * S), Math.floor(r() * S));
  for (let i = 0; i < 26; i++)
    set(px, Math.floor(r() * S), Math.floor(r() * S), r() < 0.5 ? "#b07d45" : "#5a3719");
  return px;
};

TEX.dirt_side = () => {
  const r = rng(23);
  const px = canvas();
  const bands = ["#8a5726", "#7f4f22", "#74471f", "#7d4e22", "#653d1a", "#5c3717"];
  for (let y = 0; y < S; y++) {
    const band = bands[Math.min(bands.length - 1, Math.floor((y + Math.sin(y) * 1.5) / 5.4))];
    for (let x = 0; x < S; x++) {
      const base = hex(band);
      const j = (r() - 0.5) * 18;
      set(
        px,
        x,
        y,
        base.map((c) => Math.max(0, Math.min(255, Math.round(c + j)))),
      );
    }
  }
  // top lip: lighter grassless crust
  for (let x = 0; x < S; x++) {
    set(px, x, 0, r() < 0.6 ? "#976535" : "#8a5a2d");
    set(px, x, 1, r() < 0.6 ? "#7d4f27" : "#6f4521");
  }
  for (let i = 0; i < 6; i++)
    blob(px, Math.floor(r() * S), 6 + Math.floor(r() * (S - 8)), 1 + Math.floor(r() * 2), [
      "#a99a86",
      "#7f705d",
      "#4f4234",
    ]);
  for (let i = 0; i < 30; i++)
    set(px, Math.floor(r() * S), 4 + Math.floor(r() * (S - 4)), "#5c3a17");
  return px;
};

TEX.floor = () => {
  const r = rng(37);
  const px = canvas();
  const pal = ["#4a2e10", "#3e260b", "#553514", "#33200a"];
  for (let i = 0; i < S * S; i++) px[i] = hex(pick(pal, r, [0.35, 0.3, 0.2, 0.15]));
  for (let i = 0; i < 55; i++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() * S);
    set(px, x, y, r() < 0.5 ? "#6e5236" : "#7c6750");
    if (r() < 0.4) set(px, x + 1, y, "#2a1907");
  }
  return px;
};

TEX.stone = () => {
  const r = rng(41);
  const px = canvas();
  const pal = ["#8d8478", "#7b7368", "#9a9286", "#6a6359"];
  for (let i = 0; i < S * S; i++) px[i] = hex(pick(pal, r, [0.35, 0.3, 0.2, 0.15]));
  // cracks
  for (let c = 0; c < 4; c++) {
    let x = Math.floor(r() * S);
    let y = Math.floor(r() * S);
    for (let k = 0; k < 10; k++) {
      set(px, x, y, "#4b453d");
      x += Math.floor(r() * 3) - 1;
      y += 1;
    }
  }
  for (let i = 0; i < 25; i++) set(px, Math.floor(r() * S), Math.floor(r() * S), "#b3ab9e");
  return px;
};

TEX.wood = () => {
  const r = rng(53);
  const px = canvas();
  const planks = ["#8b5a2b", "#7d5025", "#94622f", "#83552a"];
  for (let y = 0; y < S; y++) {
    const p = Math.floor(y / 8);
    for (let x = 0; x < S; x++) {
      const base = hex(planks[p % planks.length]);
      const grain = Math.sin(x * 0.7 + p * 3 + Math.sin(y * 1.3) * 0.8) * 10 + (r() - 0.5) * 8;
      set(
        px,
        x,
        y,
        base.map((c) => Math.max(0, Math.min(255, Math.round(c + grain)))),
      );
    }
    if (y % 8 === 7) for (let x = 0; x < S; x++) set(px, x, y, "#4a2c12");
    if (y % 8 === 0) for (let x = 0; x < S; x++) set(px, x, y, "#a8743d");
  }
  for (let p = 0; p < 4; p++) {
    set(px, 2, p * 8 + 3, "#3a2410");
    set(px, 29, p * 8 + 3, "#3a2410");
  }
  return px;
};

TEX.metal = () => {
  const r = rng(61);
  const px = canvas();
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const v = 95 + Math.round((r() - 0.5) * 14) + (y < 2 ? 30 : 0) - (y > 29 ? 25 : 0);
      set(px, x, y, [v, v + 3, v + 8]);
    }
  for (let i = 0; i < 4; i++) blob(px, 4 + i * 8, 16, 1, ["#c8ccd2", "#8e939a", "#3c3f44"]);
  return px;
};

TEX.gold = () => {
  const r = rng(71);
  const px = canvas();
  const pal = ["#f2b51f", "#ffd84a", "#d9971a", "#ffe98a"];
  for (let i = 0; i < S * S; i++) px[i] = hex(pick(pal, r, [0.4, 0.3, 0.2, 0.1]));
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() * S);
    set(px, x, y, "#fffbe0");
    set(px, x + 1, y, "#fff3a0");
    set(px, x, y + 1, "#fff3a0");
  }
  return px;
};

TEX.glow = () => {
  const px = canvas();
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5) / 22;
      const c = [255, Math.round(240 - d * 90), Math.round(170 - d * 140)];
      set(px, x, y, c);
    }
  for (let i = 0; i < S; i++) {
    set(px, i, 0, "#5a3a10");
    set(px, 0, i, "#5a3a10");
    set(px, i, S - 1, "#5a3a10");
    set(px, S - 1, i, "#5a3a10");
  }
  return px;
};

// Flame layers: each a noisy patch of a few close colours, so stacked layers
// read as red base, orange body, yellow-white core.
function flameTexture(seed, palette, weights) {
  return () => {
    const r = rng(seed);
    const px = canvas();
    for (let i = 0; i < S * S; i++) px[i] = hex(pick(palette, r, weights));
    // Streaks: brighter vertical runs like licking flames.
    for (let k = 0; k < 10; k++) {
      const x = Math.floor(r() * S);
      const y0 = Math.floor(r() * S);
      for (let y = y0; y < Math.min(S, y0 + 4 + Math.floor(r() * 8)); y++)
        set(px, x, y, palette[palette.length - 1]);
    }
    return px;
  };
}
TEX.fire_outer = flameTexture(
  83,
  ["#c43d2b", "#e0533d", "#ff7a2e", "#ff9b3d"],
  [0.3, 0.35, 0.25, 0.1],
);
TEX.fire_mid = flameTexture(
  84,
  ["#ff7a2e", "#ff9b3d", "#ffb347", "#ffd84a"],
  [0.25, 0.35, 0.3, 0.1],
);
TEX.fire_core = flameTexture(
  85,
  ["#ffd84a", "#ffe98a", "#fff2b0", "#fffbe0"],
  [0.3, 0.3, 0.3, 0.1],
);

TEX.ember = () => {
  const r = rng(86);
  const px = canvas();
  for (let i = 0; i < S * S; i++)
    px[i] = hex(pick(["#2a0d07", "#3a120c", "#6b1f10"], r, [0.4, 0.4, 0.2]));
  for (let k = 0; k < 40; k++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() * S);
    set(px, x, y, r() < 0.5 ? "#ff7a2e" : "#ffb347");
  }
  return px;
};

TEX.dark = () => {
  const r = rng(91);
  const px = canvas();
  for (let i = 0; i < S * S; i++)
    px[i] = hex(pick(["#0b0602", "#120903", "#1a0d04"], r, [0.5, 0.35, 0.15]));
  return px;
};

const texCache = {};
function texture(name) {
  if (!texCache[name]) {
    const buf = png(S, S, TEX[name]());
    texCache[name] = "data:image/png;base64," + buf.toString("base64");
  }
  return texCache[name];
}

// ---------- model builder ----------
function uuid(seed) {
  const h = createHash("sha1").update(seed).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function model(name) {
  const m = {
    name,
    textures: [],
    texIndex: {},
    elements: [],
    groups: [],
    outliner: [],
    nodes: {},
    animations: [],
  };
  return m;
}

function addTexture(m, name, opts = {}) {
  if (name in m.texIndex) return m.texIndex[name];
  const i = m.textures.length;
  m.texIndex[name] = i;
  m.textures.push({
    path: "",
    name,
    folder: "",
    namespace: "",
    id: String(i),
    width: S,
    height: S,
    uv_width: 16,
    uv_height: 16,
    particle: false,
    use_as_default: false,
    layers_enabled: false,
    sync_to_project: "",
    render_mode: opts.render_mode ?? "default",
    render_sides: "auto",
    frame_time: 1,
    frame_order_type: "loop",
    frame_order: "",
    frame_interpolate: false,
    visible: true,
    internal: true,
    saved: false,
    uuid: uuid(m.name + ":tex:" + name),
    relative_path: "",
    source: texture(name),
  });
  return i;
}

function attach(m, parent, entry) {
  if (!parent) m.outliner.push(entry);
  else m.nodes[parent].children.push(entry);
}

function group(m, name, origin, parent = null, rotation = [0, 0, 0]) {
  const id = uuid(m.name + ":group:" + name);
  m.groups.push({
    name,
    uuid: id,
    origin,
    rotation,
    export: true,
    visibility: true,
    mirror_uv: false,
    reset: false,
    color: 0,
    autouv: 0,
    shade: true,
    locked: false,
  });
  const node = { uuid: id, isOpen: false, children: [] };
  m.nodes[name] = node;
  attach(m, parent, node);
  return name;
}

const clamp16 = (v) => Math.max(0, Math.min(16, v));
const wrap = (v) => ((v % 16) + 16) % 16;

// Planar (world-projected) UVs so neighbouring cubes continue the texture.
function planarUV(face, f, t) {
  const [x1, y1, z1] = f;
  const [x2, y2, z2] = t;
  const vy = (y) => clamp16(7 - y); // wall top (y=7) shows the crust row of dirt_side
  switch (face) {
    case "north":
      return [clamp16(8 - x2), vy(y2), clamp16(8 - x1), vy(y1)];
    case "south":
      return [clamp16(x1 + 8), vy(y2), clamp16(x2 + 8), vy(y1)];
    case "east":
      return [clamp16(8 - z2), vy(y2), clamp16(8 - z1), vy(y1)];
    case "west":
      return [clamp16(z1 + 8), vy(y2), clamp16(z2 + 8), vy(y1)];
    case "up":
      return [clamp16(x1 + 8), clamp16(z1 + 8), clamp16(x2 + 8), clamp16(z2 + 8)];
    default:
      return [clamp16(x1 + 8), clamp16(16 - (z2 + 8)), clamp16(x2 + 8), clamp16(16 - (z1 + 8))];
  }
}

// Simple per-face UVs for props: each face shows a patch of the texture sized
// like the face, offset so different cubes don't all show the same corner.
function propUV(face, f, t, seed) {
  const w = { x: t[0] - f[0], y: t[1] - f[1], z: t[2] - f[2] };
  const dims = {
    north: [w.x, w.y],
    south: [w.x, w.y],
    east: [w.z, w.y],
    west: [w.z, w.y],
    up: [w.x, w.z],
    down: [w.x, w.z],
  }[face];
  const uw = Math.min(16, dims[0]);
  const vh = Math.min(16, dims[1]);
  const ou = Math.min(16 - uw, wrap(seed * 5));
  const ov = Math.min(16 - vh, wrap(seed * 3));
  return [ou, ov, ou + uw, ov + vh];
}

// UVs for voxel-style scenery: each face shows the part of the texture under
// its own 16-unit block, so 16-aligned cubes tile the texture seamlessly.
function blockUV(face, f, t) {
  const base = f.map((v) => Math.floor(v / 16) * 16);
  const lf = f.map((v, i) => clamp16(v - base[i]));
  const lt = t.map((v, i) => clamp16(v - base[i]));
  switch (face) {
    case "north":
      return [16 - lt[0], 16 - lt[1], 16 - lf[0], 16 - lf[1]];
    case "south":
      return [lf[0], 16 - lt[1], lt[0], 16 - lf[1]];
    case "east":
      return [16 - lt[2], 16 - lt[1], 16 - lf[2], 16 - lf[1]];
    case "west":
      return [lf[2], 16 - lt[1], lt[2], 16 - lf[1]];
    default:
      return [lf[0], lf[2], lt[0], lt[2]];
  }
}

const FACES = ["north", "east", "south", "west", "up", "down"];
let propSeed = 0;

function cube(m, name, from, to, tex, opts = {}) {
  const id = uuid(m.name + ":cube:" + name);
  const texFor = (face) => {
    const t = (opts.faceTex && opts.faceTex[face]) ?? tex;
    return t === null ? null : addTexture(m, t, opts.texOpts?.[t]);
  };
  const seed = propSeed++;
  const faces = {};
  for (const face of FACES) {
    const uv = opts.block
      ? blockUV(face, from, to)
      : opts.planar
        ? planarUV(face, from, to)
        : propUV(face, from, to, seed);
    const t = texFor(face);
    faces[face] = t === null ? { uv, texture: null } : { uv, texture: t };
  }
  const el = {
    name,
    box_uv: false,
    rescale: false,
    locked: false,
    light_emission: opts.light ?? 0,
    render_order: "default",
    allow_mirror_modeling: true,
    from,
    to,
    autouv: 0,
    color: 0,
    origin: opts.origin ?? [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    faces,
    type: "cube",
    uuid: id,
  };
  if (opts.rotation) el.rotation = opts.rotation;
  if (opts.inflate) el.inflate = opts.inflate;
  m.elements.push(el);
  attach(m, opts.parent ?? null, id);
}

function animation(m, name, length, loop, tracks) {
  const animators = {};
  for (const [groupName, channels] of Object.entries(tracks)) {
    const gid = m.nodes[groupName].uuid;
    const keyframes = [];
    for (const [channel, keys] of Object.entries(channels)) {
      for (const [time, value, interpolation = "linear"] of keys) {
        keyframes.push({
          channel,
          data_points: [{ x: String(value[0]), y: String(value[1]), z: String(value[2]) }],
          uuid: uuid(`${m.name}:${name}:${groupName}:${channel}:${time}`),
          time,
          color: -1,
          interpolation,
        });
      }
    }
    animators[gid] = { name: groupName, type: "bone", keyframes };
  }
  m.animations.push({
    uuid: uuid(m.name + ":anim:" + name),
    name,
    loop,
    override: false,
    length,
    snapping: 20,
    selected: false,
    anim_time_update: "",
    blend_weight: "",
    start_delay: "",
    loop_delay: "",
    animators,
  });
}

function serialize(m) {
  return JSON.stringify(
    {
      meta: { format_version: "5.0", model_format: "free", box_uv: false },
      name: m.name,
      model_identifier: "",
      visible_box: [1, 1, 0],
      resolution: { width: 16, height: 16 },
      elements: m.elements,
      groups: m.groups,
      outliner: m.outliner,
      textures: m.textures,
      animations: m.animations,
    },
    null,
    "\t",
  );
}

// ---------- tunnel tile ----------
// Footprint -8..8 on X/Z (16 units = 1 board cell). A 3x3 layout: corners are
// always solid, edge walls close unopened sides, the centre holds a rock plug
// on dead-end cards. The renderer toggles groups by name:
//   wall_<n|e|s|w>  visible when that edge is closed
//   beam_<n|e|s|w>  visible when that edge is open
//   plug            visible on dead-end (not connected) cards
function tunnelTile() {
  const m = model("tunnel_tile");
  const WALL_H = 7;
  const earth = { faceTex: { up: "dirt_top", down: "floor" }, planar: true };

  group(m, "floor", [0, 0, 0]);
  cube(m, "floor", [-8, 0, -8], [8, 2, 8], "floor", {
    parent: "floor",
    planar: true,
    faceTex: { north: "dirt_side", south: "dirt_side", east: "dirt_side", west: "dirt_side" },
  });

  group(m, "corners", [0, 2, 0]);
  const corners = {
    nw: [
      [-8, 2, -8],
      [-3, WALL_H, -3],
    ],
    ne: [
      [3, 2, -8],
      [8, WALL_H, -3],
    ],
    sw: [
      [-8, 2, 3],
      [-3, WALL_H, 8],
    ],
    se: [
      [3, 2, 3],
      [8, WALL_H, 8],
    ],
  };
  for (const [k, [f, t]] of Object.entries(corners))
    cube(m, "corner_" + k, f, t, "dirt_side", { ...earth, parent: "corners" });
  // A few pebbles on the crust for silhouette.
  cube(m, "pebble_nw", [-6.5, WALL_H, -6], [-5, WALL_H + 0.75, -4.75], "stone", {
    parent: "corners",
    rotation: [0, 22.5, 0],
  });
  cube(m, "pebble_se", [5, WALL_H, 4.5], [6.25, WALL_H + 0.6, 5.5], "stone", {
    parent: "corners",
    rotation: [0, -22.5, 0],
  });

  const walls = {
    n: [
      [-3, 2, -8],
      [3, WALL_H, -3],
    ],
    e: [
      [3, 2, -3],
      [8, WALL_H, 3],
    ],
    s: [
      [-3, 2, 3],
      [3, WALL_H, 8],
    ],
    w: [
      [-8, 2, -3],
      [-3, WALL_H, 3],
    ],
  };
  for (const [k, [f, t]] of Object.entries(walls)) {
    group(m, "wall_" + k, [0, 2, 0]);
    cube(m, "wall_" + k, f, t, "dirt_side", { ...earth, parent: "wall_" + k });
  }

  // Timber frames where a corridor leaves the card.
  const beam = (k, rotY) => {
    group(m, "beam_" + k, [0, 2, 0], null, [0, 0, 0]);
    // Built facing north, then rotated by a parent-less transform via cube rotation.
    const pieces = [
      ["post_l", [-3, 2, -8], [-2.25, WALL_H - 0.5, -7.25]],
      ["post_r", [2.25, 2, -8], [3, WALL_H - 0.5, -7.25]],
      ["lintel", [-3.5, WALL_H - 1.25, -8], [3.5, WALL_H - 0.25, -7.25]],
    ];
    for (const [n, f, t] of pieces)
      cube(m, `beam_${k}_${String(n)}`, f, t, "wood", {
        parent: "beam_" + k,
        origin: [0, 0, 0],
        rotation: rotY ? [0, rotY, 0] : undefined,
      });
  };
  beam("n", 0);
  beam("e", -90);
  beam("s", 180);
  beam("w", 90);

  group(m, "plug", [0, 2, 0]);
  cube(m, "rubble", [-3, 2, -3], [3, 3.5, 3], "stone", {
    parent: "plug",
    planar: true,
    faceTex: { up: "stone" },
  });
  cube(m, "rock_a", [-2.75, 2.5, -2.5], [0.25, 5.25, 0.5], "stone", {
    parent: "plug",
    origin: [-1.25, 3.5, -1],
    rotation: [0, 22.5, 0],
  });
  cube(m, "rock_b", [0, 2.5, -1], [2.5, 4.75, 1.75], "stone", {
    parent: "plug",
    origin: [1.25, 3.5, 0.5],
    rotation: [0, -22.5, 0],
  });
  cube(m, "rock_c", [-1.5, 3, 0.5], [0.75, 4.25, 2.5], "stone", {
    parent: "plug",
    origin: [0, 3.5, 1.5],
    rotation: [0, 45, 0],
  });

  return m;
}

// ---------- start card props (drawn on top of an all-open tile) ----------
function startProps() {
  const m = model("start");
  group(m, "ladder", [0, 2, 1], null, [-20, 0, 0]);
  cube(m, "rail_l", [-2, 2, 0.5], [-1.4, 20, 1.1], "wood", { parent: "ladder" });
  cube(m, "rail_r", [1.4, 2, 0.5], [2, 20, 1.1], "wood", { parent: "ladder" });
  for (let i = 0; i < 6; i++) {
    const y = 4 + i * 2.75;
    cube(m, "rung_" + i, [-1.4, y, 0.6], [1.4, y + 0.5, 1], "wood", { parent: "ladder" });
  }

  group(m, "post", [5.5, 7, 5.5]);
  cube(m, "post", [5, 7, 5], [6, 15, 6], "wood", { parent: "post" });
  cube(m, "arm", [2.75, 14, 5.1], [6, 14.75, 5.9], "wood", { parent: "post" });

  group(m, "lantern", [3.5, 14, 5.5], "post");
  cube(m, "hook", [3.35, 12.75, 5.35], [3.65, 14, 5.65], "metal", { parent: "lantern" });
  cube(m, "cap", [2.6, 12.25, 4.6], [4.4, 12.75, 6.4], "metal", { parent: "lantern" });
  cube(m, "glass", [2.8, 10.25, 4.8], [4.2, 12.25, 6.2], "glow", {
    parent: "lantern",
    texOpts: { glow: { render_mode: "emissive" } },
    light: 15,
  });
  cube(m, "base", [2.6, 9.75, 4.6], [4.4, 10.25, 6.4], "metal", { parent: "lantern" });

  animation(m, "idle", 2.4, "loop", {
    lantern: {
      rotation: [
        [0, [0, 0, 0]],
        [0.6, [0, 0, 7]],
        [1.2, [0, 0, 0]],
        [1.8, [0, 0, -7]],
        [2.4, [0, 0, 0]],
      ],
    },
  });
  return m;
}

// ---------- goal card props (drawn on top of an all-open tile) ----------
//   lid    hatch covering a face-down goal (animation "open" swings it away)
//   gold   nugget pile, visible on the gold goal
//   stone  boulder, visible on the stone goals
function goalProps() {
  const m = model("goal");
  group(m, "lid", [0, 7, -8]);
  for (let i = 0; i < 4; i++) {
    const z0 = -8 + i * 4;
    cube(m, "plank_" + i, [-8, 7, z0 + 0.1], [8, 8, z0 + 3.9], "wood", { parent: "lid" });
  }
  cube(m, "strap_w", [-6, 8, -8], [-5, 8.3, 8], "metal", { parent: "lid" });
  cube(m, "strap_e", [5, 8, -8], [6, 8.3, 8], "metal", { parent: "lid" });
  cube(m, "lock", [-1, 8, 6], [1, 9, 8.25], "metal", { parent: "lid" });

  group(m, "gold", [0, 2, 0]);
  cube(m, "heap", [-3, 2, -3], [3, 3, 3], "gold", { parent: "gold" });
  const nuggets = [
    [[-2.5, 3, -2.25], [-0.5, 4.5, -0.25], 20],
    [[0.25, 3, -2], [2.5, 5, 0], -25],
    [[-1.5, 3, 0.25], [0.75, 4.25, 2.5], 40],
    [[0.75, 3, 0.75], [2.5, 4, 2.5], 10],
    [[-0.75, 4.25, -1], [1, 6, 0.75], -15],
  ];
  nuggets.forEach(([f, t, r], i) =>
    cube(m, "nugget_" + i, f, t, "gold", { parent: "gold", rotation: [0, r, 0] }),
  );

  group(m, "stone", [0, 2, 0]);
  cube(m, "boulder", [-3, 2, -3], [3, 7, 3], "stone", {
    parent: "stone",
    inflate: 0,
    rotation: [0, 22.5, 0],
  });
  cube(m, "boulder_top", [-2, 6.5, -2], [2, 8, 2], "stone", {
    parent: "stone",
    rotation: [0, -22.5, 0],
  });

  // The hinge sits on the north edge; negative X swings the hatch up and back
  // (format 5.0 bone rotations use the same sign as the rest rotation).
  animation(m, "open", 0.8, "hold", {
    lid: {
      rotation: [
        [0, [0, 0, 0]],
        [0.12, [0, 0, -4]],
        [0.2, [-8, 0, 3]],
        [0.5, [-100, 0, 0]],
        [0.65, [-122, 0, 0]],
        [0.8, [-115, 0, 0]],
      ],
    },
  });
  return m;
}

// ---------- lobby scene ----------
// A campfire in front of a mine entrance cut into a rock cliff. Units are
// Blockbench px (16 = one board cell). The front of the scene is -Z, where the
// lobby camera stands; dwarves are placed around the fire (the origin) by code.
//   flames       scaled by the "flicker" clip; the code adds light and embers
//   lp_lantern   swings in "flicker" too
function lobbyScene() {
  const m = model("lobby");
  const rock = { faceTex: { up: "dirt_top" }, block: true };

  // Ground: 14 × 10 cells of dirt.
  group(m, "ground", [0, 0, 0]);
  for (let gx = -7; gx < 7; gx++)
    for (let gz = -5; gz < 5; gz++)
      cube(
        m,
        `ground_${gx}_${gz}`,
        [gx * 16, -4, gz * 16],
        [gx * 16 + 16, 0, gz * 16 + 16],
        "dirt_side",
        {
          parent: "ground",
          block: true,
          faceTex: { up: "dirt_top" },
        },
      );

  // Cliff along the back with a shaft entrance on the left (column 4).
  group(m, "cliff", [0, 0, 48]);
  const heights = [3, 4, 3, 2, 0, 3, 4, 5, 4, 3, 4, 3, 4, 3];
  heights.forEach((h, i) => {
    const x = -112 + i * 16;
    const isEntrance = h === 0;
    const rows = isEntrance ? 4 : h;
    for (let y = 0; y < rows; y++) {
      if (isEntrance && y < 2) continue;
      cube(m, `cliff_${i}_${y}`, [x, y * 16, 48], [x + 16, y * 16 + 16, 64], "stone", {
        ...rock,
        parent: "cliff",
      });
    }
    // A taller second row behind for depth.
    for (let y = 0; y < Math.max(h, 4) + 1; y++)
      cube(m, `cliff_back_${i}_${y}`, [x, y * 16, 64], [x + 16, y * 16 + 16, 80], "stone", {
        ...rock,
        parent: "cliff",
      });
  });
  cube(m, "shaft_dark", [-48, 0, 54], [-32, 32, 64], "dark", { parent: "cliff", block: true });

  // Timber frame around the shaft.
  group(m, "entrance", [-40, 0, 46]);
  cube(m, "post_l", [-51, 0, 44], [-48, 34, 48], "wood", { parent: "entrance" });
  cube(m, "post_r", [-32, 0, 44], [-29, 34, 48], "wood", { parent: "entrance" });
  cube(m, "lintel", [-54, 32, 43], [-26, 37, 48], "wood", { parent: "entrance" });
  cube(m, "sign", [-46, 38, 46], [-34, 44, 47], "wood", {
    parent: "entrance",
    rotation: [0, 0, -4],
  });

  // Rails out of the shaft with a cart full of gold.
  group(m, "rails", [-40, 0, 20]);
  for (let i = 0; i < 9; i++) {
    const z = 50 - i * 8;
    cube(m, `sleeper_${i}`, [-47, 0, z - 2], [-33, 1, z], "wood", { parent: "rails" });
  }
  cube(m, "rail_l", [-45, 1, -16], [-44, 2, 56], "metal", { parent: "rails" });
  cube(m, "rail_r", [-36, 1, -16], [-35, 2, 56], "metal", { parent: "rails" });
  group(m, "cart", [-40, 2, 22], "rails");
  cube(m, "cart_body", [-48, 4, 14], [-32, 14, 30], "metal", { parent: "cart" });
  cube(m, "cart_inside", [-46, 8, 16], [-34, 14.5, 28], "wood", { parent: "cart" });
  cube(m, "cart_load", [-45, 13, 17], [-35, 16, 27], "gold", { parent: "cart" });
  for (const [n, x, z] of [
    ["fl", -49, 15],
    ["fr", -32, 15],
    ["bl", -49, 25],
    ["br", -32, 25],
  ])
    cube(m, `wheel_${n}`, [x, 1, z], [x + 1, 6, z + 4], "metal", { parent: "cart" });

  // Crates, a barrel and a lantern post on the right.
  group(m, "crates", [64, 0, 30]);
  cube(m, "crate_a", [52, 0, 26], [66, 14, 40], "wood", { parent: "crates" });
  cube(m, "crate_b", [66, 0, 30], [78, 12, 42], "wood", { parent: "crates", rotation: [0, 12, 0] });
  cube(m, "crate_c", [55, 14, 28], [66, 25, 39], "wood", {
    parent: "crates",
    rotation: [0, -10, 0],
  });
  cube(m, "barrel", [82, 0, 20], [92, 14, 30], "wood", { parent: "crates" });
  cube(m, "barrel_band", [81.5, 9, 19.5], [92.5, 10.5, 30.5], "metal", { parent: "crates" });

  group(m, "lantern_post", [24, 0, 40]);
  cube(m, "lp_post", [22, 0, 38], [25, 34, 41], "wood", { parent: "lantern_post" });
  cube(m, "lp_arm", [14, 31, 38.5], [25, 33, 40.5], "wood", { parent: "lantern_post" });
  group(m, "lp_lantern", [16, 31, 39.5], "lantern_post");
  cube(m, "lp_cap", [13.5, 27, 37], [18.5, 28.5, 42], "metal", { parent: "lp_lantern" });
  cube(m, "lp_glass", [14, 22, 37.5], [18, 27, 41.5], "glow", { parent: "lp_lantern", light: 15 });
  cube(m, "lp_base", [13.5, 21, 37], [18.5, 22, 42], "metal", { parent: "lp_lantern" });

  // Campfire at the origin: stone ring, glowing embers, a teepee of logs and
  // three nested flame layers (red base, orange body, yellow core).
  group(m, "fire", [0, 0, 0]);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const x = Math.cos(a) * 11;
    const z = Math.sin(a) * 11;
    const h = 3 + (i % 3) * 0.75;
    cube(m, `ring_${i}`, [x - 2.75, 0, z - 2.25], [x + 2.75, h, z + 2.25], "stone", {
      parent: "fire",
      rotation: [0, Math.round((-a * 180) / Math.PI), 0],
    });
  }
  const embers = [
    [-5, -2, 3],
    [2, -5, 3],
    [4, 1, 2.5],
    [-2, 4, 3],
    [-4, 2, 2],
    [1, 3, 2.5],
    [-1, -3, 2.5],
  ];
  embers.forEach(([x, z, s2], i) =>
    cube(m, `ember_${i}`, [x - s2 / 2, 0, z - s2 / 2], [x + s2 / 2, 1.5, z + s2 / 2], "ember", {
      parent: "fire",
      light: 10,
      rotation: [0, (i * 37) % 90, 0],
    }),
  );
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const x = Math.cos(a) * 6;
    const z = Math.sin(a) * 6;
    const tilt = 32;
    // Lean each log's top towards the centre (small-angle mix of X and Z tilt).
    cube(m, `log_${i}`, [x - 1.25, 0, z - 1.25], [x + 1.25, 13, z + 1.25], "wood", {
      parent: "fire",
      origin: [x, 0, z],
      rotation: [Math.round(-tilt * Math.sin(a)), 0, Math.round(tilt * Math.cos(a))],
    });
  }

  const glow = { light: 15 };
  group(m, "flames", [0, 1, 0], "fire");
  group(m, "flame_outer", [0, 1, 0], "flames");
  cube(m, "outer_body", [-4, 1, -4], [4, 7, 4], "fire_outer", {
    ...glow,
    parent: "flame_outer",
    rotation: [0, 45, 0],
  });
  const tongues = [
    [-3.5, -1, 9],
    [3, 1.5, 8],
    [0.5, -3.5, 10],
    [-1, 3.5, 7.5],
  ];
  tongues.forEach(([x, z, h], i) =>
    cube(m, `outer_tongue_${i}`, [x - 1.25, 1, z - 1.25], [x + 1.25, h, z + 1.25], "fire_outer", {
      ...glow,
      parent: "flame_outer",
      rotation: [0, 45, 0],
    }),
  );
  group(m, "flame_mid", [0, 1, 0], "flames");
  cube(m, "mid_body", [-2.75, 1, -2.75], [2.75, 10, 2.75], "fire_mid", {
    ...glow,
    parent: "flame_mid",
    rotation: [0, 45, 0],
  });
  cube(m, "mid_tongue_a", [-3, 1, -0.5], [-1, 11.5, 1.5], "fire_mid", {
    ...glow,
    parent: "flame_mid",
    rotation: [0, 20, 0],
  });
  cube(m, "mid_tongue_b", [1, 1, -1.5], [3, 12, 0.5], "fire_mid", {
    ...glow,
    parent: "flame_mid",
    rotation: [0, -25, 0],
  });
  group(m, "flame_core", [0, 1, 0], "flames");
  cube(m, "core_body", [-1.5, 1, -1.5], [1.5, 13, 1.5], "fire_core", {
    ...glow,
    parent: "flame_core",
    rotation: [0, 45, 0],
  });
  cube(m, "core_tip", [-0.75, 13, -0.75], [0.75, 16.5, 0.75], "fire_core", {
    ...glow,
    parent: "flame_core",
    rotation: [0, 45, 0],
  });

  // A log bench and a pickaxe stuck in the ground.
  group(m, "bench", [-40, 0, -34]);
  cube(m, "bench_log", [-56, 0, -38], [-26, 5, -31], "wood", {
    parent: "bench",
    rotation: [0, 18, 0],
  });
  group(m, "pickaxe", [44, 0, -20]);
  cube(m, "pick_handle", [43, 0, -21], [45, 18, -19], "wood", {
    parent: "pickaxe",
    origin: [44, 0, -20],
    rotation: [0, 0, 14],
  });
  cube(m, "pick_head", [38, 16, -21.5], [52, 19, -18.5], "metal", {
    parent: "pickaxe",
    origin: [44, 0, -20],
    rotation: [0, 0, 14],
  });

  // Each flame layer breathes on its own rhythm; the whole fire sways a bit.
  const breathe = (amp, phase) =>
    [0, 0.2, 0.4, 0.6, 0.8].map((t, i) => {
      const k = Math.sin((i / 4) * Math.PI * 2 + phase);
      return [t, [1 + k * amp * 0.35, 1 + k * amp, 1 + k * amp * 0.35]];
    });
  animation(m, "flicker", 0.8, "loop", {
    flames: {
      rotation: [
        [0, [0, 0, 0]],
        [0.4, [0, 12, 1.5]],
        [0.8, [0, 0, 0]],
      ],
    },
    flame_outer: { scale: breathe(0.08, 0) },
    flame_mid: { scale: breathe(0.14, 1.9) },
    flame_core: { scale: breathe(0.22, 3.7) },
    lp_lantern: {
      rotation: [
        [0, [0, 0, 2]],
        [0.4, [0, 0, -2]],
        [0.8, [0, 0, 2]],
      ],
    },
  });
  return m;
}

for (const dir of [outDir, mirrorDir].filter(Boolean)) {
  mkdirSync(dir, { recursive: true });
  propSeed = 0;
  writeFileSync(join(dir, "tunnel_tile.bbmodel"), serialize(tunnelTile()));
  writeFileSync(join(dir, "start.bbmodel"), serialize(startProps()));
  writeFileSync(join(dir, "goal.bbmodel"), serialize(goalProps()));
  writeFileSync(join(dir, "lobby.bbmodel"), serialize(lobbyScene()));
}
console.log("ok");
