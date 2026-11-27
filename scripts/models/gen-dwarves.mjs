// Regenerates the dwarves; running it OVERWRITES any hand edits made in
// Blockbench. Run from the repo root:
//   node scripts/models/gen-dwarves.mjs src/assets/models/dwarves
// Generates the 8 playable dwarves as Blockbench models (format 5.0, free).
// Shared rig + animations; each variant picks headgear, beard style, tool and
// palette, painted into its own 64×64 atlas (1 uv unit = 1 px).
// Usage: node gen-dwarves.mjs <outDir> [<mirrorDir>]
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
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function png(w, h, px) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b, a = 255] = px[y * w + x];
      raw.set([r, g, b, a], y * (w * 4 + 1) + 1 + x * 4);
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
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const shade = (h, k) => hex(h).map((c) => Math.max(0, Math.min(255, Math.round(c * k))));

// ---------- atlas ----------
const A = 64;
// Each region is an 8×8 patch of the atlas.
const R = {
  SKIN: [0, 0],
  FACE: [8, 0],
  HAIR: [16, 0],
  BEARD: [24, 0],
  SHIRT: [32, 0],
  SHIRT_FRONT: [40, 0],
  PANTS: [48, 0],
  BOOTS: [56, 0],
  BELT: [0, 8],
  BUCKLE: [8, 8],
  HAT: [16, 8],
  HAT_TRIM: [24, 8],
  LAMP: [32, 8],
  WOOD: [40, 8],
  METAL: [48, 8],
  NOSE: [56, 8],
  BEARD_DARK: [0, 16],
};

function paintAtlas(v, seed) {
  const r = rng(seed);
  const px = Array.from({ length: A * A }, () => [0, 0, 0, 0]);
  const put = (x, y, c) => (px[y * A + x] = Array.isArray(c) ? [...c, 255] : [...hex(c), 255]);
  const region = (name, fn) => {
    const [ox, oy] = R[name];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) put(ox + x, oy + y, fn(x, y));
  };
  const noisy =
    (base, amt = 0.08) =>
    () =>
      shade(base, 1 + (r() - 0.5) * 2 * amt);

  region("SKIN", noisy(v.skin, 0.04));
  region("NOSE", (x, y) => shade(v.skin, y > 5 ? 0.78 : 0.88 + (r() - 0.5) * 0.06));
  region("HAIR", noisy(v.hair ?? v.beard, 0.12));
  region("BEARD", (x, y) =>
    shade(v.beard, (x + (y >> 1)) % 3 === 0 ? 0.8 : 1 + (r() - 0.5) * 0.12),
  );
  region("BEARD_DARK", () => shade(v.beard, 0.72 + (r() - 0.5) * 0.08));
  region("SHIRT", noisy(v.shirt, 0.07));
  region("SHIRT_FRONT", (x, y) => {
    if (x === 1 || x === 6) return shade(v.pants, 0.8); // braces
    if (x === 3 && y % 3 === 1) return shade(v.shirt, 0.6); // buttons
    return shade(v.shirt, 1 + (r() - 0.5) * 0.14);
  });
  region("PANTS", noisy(v.pants, 0.08));
  region("BOOTS", (x, y) =>
    y === 7 ? shade("#2a1a0e", 1) : shade("#4a2c18", y < 2 ? 1.15 : 1 + (r() - 0.5) * 0.1),
  );
  region("BELT", (x, y) => shade("#5c3a1c", y === 0 || y === 7 ? 0.7 : 1 + (r() - 0.5) * 0.1));
  region("BUCKLE", (x, y) =>
    x === 0 || y === 0 || x === 7 || y === 7
      ? shade("#f2b51f", 0.75)
      : hex(x === 1 && y === 1 ? "#fff3a0" : "#f2b51f"),
  );
  region("HAT", (x, y) => shade(v.hatColor, (y === 0 ? 1.18 : 1) + (r() - 0.5) * 0.1));
  region("HAT_TRIM", () => shade(v.hatColor, 0.68 + (r() - 0.5) * 0.08));
  region("LAMP", (x, y) => hex(Math.hypot(x - 3.5, y - 3.5) < 2 ? "#fffbe0" : "#ffd84a"));
  region("WOOD", (x, y) =>
    shade("#8b5a2b", 1 + Math.sin(y * 1.7 + x * 0.3) * 0.08 + (r() - 0.5) * 0.06),
  );
  region("METAL", (x, y) => shade("#8e939a", (y < 2 ? 1.2 : 1) + (r() - 0.5) * 0.1));

  // Face: brows, eyes looking slightly inward, rosy cheeks. Lower rows sit
  // under the moustache.
  region("FACE", (x, y) => {
    if (y === 2 && (x === 1 || x === 2 || x === 5 || x === 6))
      return shade(v.hair ?? v.beard, 0.85);
    if (y === 3 && (x === 1 || x === 6)) return hex("#f3ecdf");
    if (y === 3 && (x === 2 || x === 5)) return hex("#1c1007");
    if (y === 4 && (x === 0 || x === 7))
      return shade(v.skin, 0.9).map((c, i) => (i === 0 ? Math.min(255, c + 30) : c));
    return shade(v.skin, 1 + (r() - 0.5) * 0.05);
  });
  return "data:image/png;base64," + png(A, A, px).toString("base64");
}

// ---------- model builder ----------
const uuid = (seed) => {
  const h = createHash("sha1").update(seed).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

function model(name, textureSource) {
  const m = { name, elements: [], groups: [], outliner: [], nodes: {}, animations: [] };
  m.textures = [
    {
      path: "",
      name: "skin",
      folder: "",
      namespace: "",
      id: "0",
      width: A,
      height: A,
      uv_width: A,
      uv_height: A,
      particle: false,
      use_as_default: false,
      layers_enabled: false,
      sync_to_project: "",
      render_mode: "default",
      render_sides: "auto",
      frame_time: 1,
      frame_order_type: "loop",
      frame_order: "",
      frame_interpolate: false,
      visible: true,
      internal: true,
      saved: false,
      uuid: uuid(name + ":tex"),
      relative_path: "",
      source: textureSource,
    },
  ];
  return m;
}
const attach = (m, parent, entry) =>
  parent ? m.nodes[parent].children.push(entry) : m.outliner.push(entry);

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
}

const FACES = ["north", "east", "south", "west", "up", "down"];
function faceDims(face, f, t) {
  const w = [t[0] - f[0], t[1] - f[1], t[2] - f[2]];
  return {
    north: [w[0], w[1]],
    south: [w[0], w[1]],
    east: [w[2], w[1]],
    west: [w[2], w[1]],
    up: [w[0], w[2]],
    down: [w[0], w[2]],
  }[face];
}

function cube(m, name, from, to, region, opts = {}) {
  const faces = {};
  for (const face of FACES) {
    const reg = R[opts.faces?.[face] ?? region];
    const [fw, fh] = faceDims(face, from, to);
    const uw = Math.min(8, Math.max(0.5, fw));
    const uh = Math.min(8, Math.max(0.5, fh));
    faces[face] = { uv: [reg[0], reg[1], reg[0] + uw, reg[1] + uh], texture: 0 };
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
    origin: opts.origin ?? from.map((v, i) => (v + to[i]) / 2),
    faces,
    type: "cube",
    uuid: uuid(m.name + ":cube:" + name),
  };
  if (opts.rotation) el.rotation = opts.rotation;
  m.elements.push(el);
  attach(m, opts.parent, el.uuid);
}

// Mirror helper for left/right pairs: x → -x.
const mx = ([a, b, c], [d, e, f]) => [
  [-d, b, c],
  [-a, e, f],
];

function animation(m, name, length, loop, tracks) {
  const animators = {};
  for (const [bone, channels] of Object.entries(tracks)) {
    const keyframes = [];
    for (const [channel, keys] of Object.entries(channels))
      for (const [time, value, interpolation = "catmullrom"] of keys)
        keyframes.push({
          channel,
          data_points: [{ x: String(value[0]), y: String(value[1]), z: String(value[2]) }],
          uuid: uuid(`${m.name}:${name}:${bone}:${channel}:${time}`),
          time,
          color: -1,
          interpolation,
        });
    animators[m.nodes[bone].uuid] = { name: bone, type: "bone", keyframes };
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

// ---------- the dwarf ----------
function dwarf(v) {
  const m = model(v.id, paintAtlas(v, v.seed));

  group(m, "root", [0, 0, 0]);

  // Legs pivot at the hip.
  group(m, "leg_r", [2, 5, 0], "root");
  cube(m, "leg_r", [0.5, 2, -1.5], [3.5, 5, 1.5], "PANTS", { parent: "leg_r" });
  cube(m, "boot_r", [0.25, 0, -2.5], [3.75, 2, 1.75], "BOOTS", { parent: "leg_r" });
  group(m, "leg_l", [-2, 5, 0], "root");
  cube(m, "leg_l", ...mx([0.5, 2, -1.5], [3.5, 5, 1.5]), "PANTS", { parent: "leg_l" });
  cube(m, "boot_l", ...mx([0.25, 0, -2.5], [3.75, 2, 1.75]), "BOOTS", { parent: "leg_l" });

  group(m, "body", [0, 5, 0], "root");
  cube(m, "torso", [-4.5, 5, -3], [4.5, 12, 3], "SHIRT", {
    parent: "body",
    faces: { north: "SHIRT_FRONT" },
  });
  cube(m, "belt", [-4.75, 6.5, -3.25], [4.75, 8, 3.25], "BELT", { parent: "body" });
  cube(m, "buckle", [-1, 6.25, -3.5], [1, 8.25, -3.25], "BUCKLE", { parent: "body" });

  // Arms pivot at the shoulder.
  group(m, "arm_r", [5.5, 11.5, 0], "body");
  cube(m, "sleeve_r", [4.5, 7, -1.5], [7.5, 12, 1.5], "SHIRT", { parent: "arm_r" });
  cube(m, "hand_r", [4.75, 5.25, -1.25], [7.25, 7, 1.25], "SKIN", { parent: "arm_r" });
  group(m, "arm_l", [-5.5, 11.5, 0], "body");
  cube(m, "sleeve_l", ...mx([4.5, 7, -1.5], [7.5, 12, 1.5]), "SHIRT", { parent: "arm_l" });
  cube(m, "hand_l", ...mx([4.75, 5.25, -1.25], [7.25, 7, 1.25]), "SKIN", { parent: "arm_l" });

  if (v.tool === "pick") {
    // Held pointing forward-down, so the dig swing ends with the head in the ground.
    group(m, "tool_pick", [6, 6, 0], "arm_r", [-45, 0, 0]);
    cube(m, "pick_handle", [5.5, 5.5, -8], [6.5, 6.5, 0.5], "WOOD", { parent: "tool_pick" });
    cube(m, "pick_head", [5.25, 3, -9], [6.75, 9.5, -7.5], "METAL", { parent: "tool_pick" });
    cube(m, "pick_tip_top", [5.5, 9.5, -8.75], [6.5, 10.5, -8], "METAL", { parent: "tool_pick" });
    cube(m, "pick_tip_bottom", [5.5, 2, -8.75], [6.5, 3, -8], "METAL", { parent: "tool_pick" });
  }
  if (v.tool === "lantern") {
    group(m, "tool_lantern", [-6, 5.5, 0], "arm_l");
    cube(m, "lantern_hook", [-6.25, 3.5, -0.25], [-5.75, 5.5, 0.25], "METAL", {
      parent: "tool_lantern",
    });
    cube(m, "lantern_cap", [-7.25, 3, -1.25], [-4.75, 3.75, 1.25], "METAL", {
      parent: "tool_lantern",
    });
    cube(m, "lantern_glass", [-7, 1, -1], [-5, 3, 1], "LAMP", {
      parent: "tool_lantern",
      light: 15,
    });
    cube(m, "lantern_base", [-7.25, 0.5, -1.25], [-4.75, 1, 1.25], "METAL", {
      parent: "tool_lantern",
    });
  }

  group(m, "head", [0, 12, 0], "body");
  cube(m, "head", [-4, 12, -4], [4, 20, 4], "SKIN", {
    parent: "head",
    faces: { north: "FACE", up: "HAIR", south: "HAIR" },
  });
  cube(m, "nose", [-1, 14.5, -5], [1, 16.5, -4], "NOSE", { parent: "head" });

  group(m, "beard", [0, 15, -4], "head");
  cube(m, "moustache", [-3.25, 14, -5.25], [3.25, 15, -4.5], "BEARD_DARK", { parent: "beard" });
  cube(m, "sideburn_r", [4, 13, -4.25], [4.5, 17, 0], "BEARD", { parent: "beard" });
  cube(m, "sideburn_l", [-4.5, 13, -4.25], [-4, 17, 0], "BEARD", { parent: "beard" });
  if (v.beardStyle === "long") {
    cube(m, "beard_main", [-4.25, 9, -4.75], [4.25, 14.5, -3.75], "BEARD", { parent: "beard" });
    cube(m, "beard_tip", [-2.75, 6.5, -4.5], [2.75, 9, -3.5], "BEARD", { parent: "beard" });
  } else if (v.beardStyle === "short") {
    cube(m, "beard_main", [-4.25, 11, -4.75], [4.25, 14.5, -3.75], "BEARD", { parent: "beard" });
  } else {
    cube(m, "beard_main", [-4.25, 10.5, -4.75], [4.25, 14.5, -3.75], "BEARD", { parent: "beard" });
    cube(m, "braid_r", [1.5, 6, -4.5], [3, 10.5, -3.5], "BEARD", { parent: "beard" });
    cube(m, "braid_l", [-3, 6, -4.5], [-1.5, 10.5, -3.5], "BEARD", { parent: "beard" });
    cube(m, "braid_tie_r", [1.25, 7, -4.75], [3.25, 7.75, -3.25], "BUCKLE", { parent: "beard" });
    cube(m, "braid_tie_l", [-3.25, 7, -4.75], [-1.25, 7.75, -3.25], "BUCKLE", { parent: "beard" });
  }

  group(m, "hat", [0, 19, 0], "head");
  if (v.hat === "helmet") {
    cube(m, "helmet_dome", [-4.5, 19.5, -4.5], [4.5, 22.5, 4.5], "HAT", { parent: "hat" });
    cube(m, "helmet_brim", [-5, 19, -5.25], [5, 19.75, 5], "HAT_TRIM", { parent: "hat" });
    cube(m, "lamp_housing", [-1.5, 19.75, -5.25], [1.5, 22.25, -4.5], "METAL", { parent: "hat" });
    cube(m, "lamp_lens", [-1, 20.25, -5.5], [1, 21.75, -5.25], "LAMP", {
      parent: "hat",
      light: 15,
    });
  } else if (v.hat === "hood") {
    cube(m, "hood_top", [-4.75, 19.75, -4.5], [4.75, 21.75, 4.75], "HAT", { parent: "hat" });
    cube(m, "hood_side_r", [4, 12.5, -4.5], [4.75, 19.75, 4.75], "HAT", { parent: "hat" });
    cube(m, "hood_side_l", [-4.75, 12.5, -4.5], [-4, 19.75, 4.75], "HAT", { parent: "hat" });
    cube(m, "hood_back", [-4, 12.5, 4], [4, 19.75, 4.75], "HAT", { parent: "hat" });
    cube(m, "hood_rim", [-4.75, 19.25, -4.75], [4.75, 20, -4.25], "HAT_TRIM", { parent: "hat" });
    cube(m, "hood_tip", [-1.5, 17.5, 4.5], [1.5, 20.5, 8], "HAT", {
      parent: "hat",
      origin: [0, 19, 4.75],
      rotation: [-30, 0, 0],
    });
  } else if (v.hat === "beanie") {
    cube(m, "beanie", [-4.25, 19.5, -4.25], [4.25, 22.5, 4.25], "HAT", { parent: "hat" });
    cube(m, "beanie_fold", [-4.5, 18.75, -4.5], [4.5, 20.25, 4.5], "HAT_TRIM", { parent: "hat" });
    cube(m, "pompom", [-1.25, 22.5, -1.25], [1.25, 24.5, 1.25], "HAT_TRIM", { parent: "hat" });
  } else {
    cube(m, "bandana", [-4.25, 17.75, -4.25], [4.25, 19.75, 4.25], "HAT", { parent: "hat" });
    cube(m, "bandana_knot", [-1, 17.5, 4.25], [1, 19.5, 5.5], "HAT_TRIM", { parent: "hat" });
    cube(m, "bandana_tail_r", [0.25, 14.5, 5], [1.5, 17.5, 5.75], "HAT", {
      parent: "hat",
      origin: [0.75, 17.5, 5.25],
      rotation: [0, 0, -12],
    });
    cube(m, "bandana_tail_l", [-1.5, 14.5, 5], [-0.25, 17.5, 5.75], "HAT", {
      parent: "hat",
      origin: [-0.75, 17.5, 5.25],
      rotation: [0, 0, 12],
    });
  }

  // ---------- animations ----------
  // Format 5.0 sign convention (same as rest rotation, three.js axes):
  //   arm X > 0 swings forward (-Z), arm_r Z > 0 / arm_l Z < 0 raise sideways,
  //   head X > 0 tilts the face up, body X < 0 leans forward.
  animation(m, "idle", 2.4, "loop", {
    body: {
      position: [
        [0, [0, 0, 0]],
        [1.2, [0, 0.3, 0]],
        [2.4, [0, 0, 0]],
      ],
    },
    head: {
      rotation: [
        [0, [0, 0, 0]],
        [0.6, [0, 0, 2.5]],
        [1.2, [1.5, 0, 0]],
        [1.8, [0, 0, -2.5]],
        [2.4, [0, 0, 0]],
      ],
    },
    arm_r: {
      rotation: [
        [0, [0, 0, 2]],
        [1.2, [3, 0, 4]],
        [2.4, [0, 0, 2]],
      ],
    },
    arm_l: {
      rotation: [
        [0, [0, 0, -2]],
        [1.2, [-3, 0, -4]],
        [2.4, [0, 0, -2]],
      ],
    },
  });
  animation(m, "wave", 1.6, "loop", {
    arm_l: {
      rotation: [
        [0, [0, 0, -145]],
        [0.4, [0, 0, -168]],
        [0.8, [0, 0, -145]],
        [1.2, [0, 0, -168]],
        [1.6, [0, 0, -145]],
      ],
    },
    head: {
      rotation: [
        [0, [4, 0, -6]],
        [0.8, [4, 0, -3]],
        [1.6, [4, 0, -6]],
      ],
    },
    body: {
      rotation: [
        [0, [0, 0, -2]],
        [0.8, [0, 0, -3]],
        [1.6, [0, 0, -2]],
      ],
    },
  });
  animation(m, "cheer", 0.8, "loop", {
    root: {
      position: [
        [0, [0, 0, 0], "linear"],
        [0.2, [0, 2.6, 0]],
        [0.4, [0, 0, 0], "linear"],
        [0.8, [0, 0, 0]],
      ],
    },
    arm_r: {
      rotation: [
        [0, [0, 0, 150]],
        [0.2, [0, 0, 168]],
        [0.4, [0, 0, 150]],
        [0.8, [0, 0, 155]],
      ],
    },
    arm_l: {
      rotation: [
        [0, [0, 0, -150]],
        [0.2, [0, 0, -168]],
        [0.4, [0, 0, -150]],
        [0.8, [0, 0, -155]],
      ],
    },
    head: {
      rotation: [
        [0, [8, 0, 0]],
        [0.2, [14, 0, 0]],
        [0.8, [8, 0, 0]],
      ],
    },
    leg_r: {
      rotation: [
        [0, [0, 0, 0]],
        [0.2, [-12, 0, 0]],
        [0.4, [0, 0, 0]],
      ],
    },
    leg_l: {
      rotation: [
        [0, [0, 0, 0]],
        [0.2, [12, 0, 0]],
        [0.4, [0, 0, 0]],
      ],
    },
  });
  animation(m, "dig", 0.9, "loop", {
    arm_r: {
      rotation: [
        [0, [150, 0, 0]],
        [0.3, [160, 0, 0]],
        [0.45, [10, 0, 0], "linear"],
        [0.6, [15, 0, 0]],
        [0.9, [150, 0, 0]],
      ],
    },
    arm_l: {
      rotation: [
        [0, [40, 0, 0]],
        [0.45, [20, 0, 0]],
        [0.9, [40, 0, 0]],
      ],
    },
    body: {
      rotation: [
        [0, [3, 0, 0]],
        [0.45, [-10, 0, 0], "linear"],
        [0.9, [3, 0, 0]],
      ],
    },
    head: {
      rotation: [
        [0, [4, 0, 0]],
        [0.45, [-6, 0, 0]],
        [0.9, [4, 0, 0]],
      ],
    },
  });
  animation(m, "sad", 1.2, "hold", {
    head: {
      rotation: [
        [0, [0, 0, 0]],
        [0.6, [-24, 0, 0]],
        [1.2, [-22, 0, 3]],
      ],
    },
    body: {
      rotation: [
        [0, [0, 0, 0]],
        [0.6, [-7, 0, 0]],
        [1.2, [-6, 0, 0]],
      ],
      position: [
        [0, [0, 0, 0]],
        [1.2, [0, -0.4, 0]],
      ],
    },
    arm_r: {
      rotation: [
        [0, [0, 0, 0]],
        [1.2, [-6, 0, -4]],
      ],
    },
    arm_l: {
      rotation: [
        [0, [0, 0, 0]],
        [1.2, [-6, 0, 4]],
      ],
    },
  });

  return JSON.stringify(
    {
      meta: { format_version: "5.0", model_format: "free", box_uv: false },
      name: m.name,
      model_identifier: "",
      visible_box: [1, 1, 0],
      resolution: { width: A, height: A },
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

// Order = avatarId 1..8.
const DWARVES = [
  {
    id: "dwarf_1",
    hat: "helmet",
    beardStyle: "long",
    tool: "pick",
    skin: "#e8b48a",
    beard: "#c0612a",
    shirt: "#4f6b2a",
    pants: "#5c3a1c",
    hatColor: "#e0a422",
  },
  {
    id: "dwarf_2",
    hat: "hood",
    beardStyle: "braids",
    tool: "lantern",
    skin: "#8d5a3b",
    beard: "#2a1c14",
    shirt: "#c9a56a",
    pants: "#3a2a1c",
    hatColor: "#8a2f2a",
  },
  {
    id: "dwarf_3",
    hat: "beanie",
    beardStyle: "long",
    tool: null,
    skin: "#f0c8a8",
    beard: "#e6e0d2",
    hair: "#cfc8b8",
    shirt: "#6b4a8a",
    pants: "#3a3040",
    hatColor: "#2f5d7a",
  },
  {
    id: "dwarf_4",
    hat: "bandana",
    beardStyle: "short",
    tool: "pick",
    skin: "#d49a72",
    beard: "#d0782e",
    shirt: "#8a5a2a",
    pants: "#40301c",
    hatColor: "#2a7a6b",
  },
  {
    id: "dwarf_5",
    hat: "helmet",
    beardStyle: "braids",
    tool: "lantern",
    skin: "#b07a52",
    beard: "#6b3a1a",
    shirt: "#a33a2a",
    pants: "#3a2a1c",
    hatColor: "#8e939a",
  },
  {
    id: "dwarf_6",
    hat: "hood",
    beardStyle: "long",
    tool: "pick",
    skin: "#e8b48a",
    beard: "#e0c070",
    shirt: "#4a5a7a",
    pants: "#4a3a22",
    hatColor: "#3f5a2a",
  },
  {
    id: "dwarf_7",
    hat: "beanie",
    beardStyle: "short",
    tool: null,
    skin: "#5c3a24",
    beard: "#1c1410",
    shirt: "#c98a12",
    pants: "#2a2a30",
    hatColor: "#6a3a7a",
  },
  {
    id: "dwarf_8",
    hat: "helmet",
    beardStyle: "braids",
    tool: "lantern",
    skin: "#c98d66",
    beard: "#9a9286",
    shirt: "#2f4a6b",
    pants: "#3a2a1c",
    hatColor: "#b8662a",
  },
].map((v, i) => ({ ...v, seed: 100 + i * 17 }));

for (const dir of [outDir, mirrorDir].filter(Boolean)) {
  mkdirSync(dir, { recursive: true });
  for (const v of DWARVES) writeFileSync(join(dir, `${v.id}.bbmodel`), dwarf(v));
}
console.log("ok", DWARVES.length);
